import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

import { clampView, FIT, PAN_STEP, panBy, reveal, zoomAt, ZOOM_STEP, type View, type ViewBox } from "../../atlas/viewport";
import { Button } from "../ui/Button";

export type MapMarker = {
  id: string;
  /** Position as a fraction of the art, 0 to 1. */
  u: number;
  v: number;
  node: ReactNode;
};

type MapViewportProps = {
  /** The decorative art. All information is in the markers and the page's HTML. */
  art: string;
  viewBox: ViewBox;
  /** Names the map for assistive technology, e.g. "Map of Breaker Ridge". */
  label: string;
  markers: readonly MapMarker[];
  /** What the markers are, e.g. "Destinations". */
  markersLabel: string;
  /** Drawn over the art in its own units: the route layer. Decorative. */
  overlay?: ReactNode;
  /** Tallest the frame may be; the width follows the art's aspect ratio. */
  maxHeight?: string;
};

/** Pointer travel, in pixels, before a press becomes a drag (and stops being a click). */
const DRAG_THRESHOLD = 4;

/**
 * The atlas's pan-and-zoom frame (P5-04-02 to P5-04-05). Zooming never
 * navigates: only the markers do, and only when activated. The view is
 * local state, never in the URL.
 *
 * - Pointer drag pans once zoomed in; two-finger pinch and ctrl/⌘ + wheel
 *   (trackpad pinch) zoom about the gesture.
 * - Keyboard, with the map focused: arrows pan, + and − zoom, 0 fits.
 * - Buttons do the same, so nothing needs a drag.
 * - A marker that takes focus is panned into view.
 * - Reduced motion: the view changes without animating.
 */
export function MapViewport({ art, viewBox, label, markers, markersLabel, overlay, maxHeight = "70vh" }: MapViewportProps) {
  const [view, setView] = useState<View>(FIT);
  const [dragging, setDragging] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ view: View; points: { x: number; y: number }[]; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const helpId = useId();
  const [, , w, h] = viewBox;
  const ratio = w / h;

  const rect = () => frame.current?.getBoundingClientRect();

  const zoomBy = useCallback((factor: number) => setView((current) => zoomAt(current, current.scale * factor)), []);

  // ctrl/⌘ + wheel (and trackpad pinch, which browsers report that way) zooms about the cursor.
  // Plain wheel scrolls the page, as everywhere else. Needs a non-passive listener to stop page zoom.
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const box = element.getBoundingClientRect();
      const fx = (event.clientX - box.left) / box.width;
      const fy = (event.clientY - box.top) / box.height;
      setView((current) => zoomAt(current, current.scale * Math.exp(-event.deltaY / 200), fx, fy));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  const startGesture = () => {
    gesture.current = { view, points: [...pointers.current.values()], moved: false };
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    startGesture();
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const box = rect();
    if (!box) return;
    const now = [...pointers.current.values()];
    const start = gesture.current;

    if (now.length >= 2 && start.points.length >= 2) {
      const span = (p: { x: number; y: number }[]) => Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1;
      const mid = (p: { x: number; y: number }[]) => ({ x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 });
      const m0 = mid(start.points);
      const m1 = mid(now);
      const zoomed = zoomAt(start.view, start.view.scale * (span(now) / span(start.points)), (m0.x - box.left) / box.width, (m0.y - box.top) / box.height);
      start.moved = true;
      setDragging(true);
      setView(panBy(zoomed, (m1.x - m0.x) / box.width, (m1.y - m0.y) / box.height));
      return;
    }

    const [p0] = start.points;
    const [p1] = now;
    if (!p0 || !p1) return;
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    if (!start.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (start.view.scale <= 1) return; // Nothing to pan at full view; let the page scroll.
    if (!start.moved) {
      start.moved = true;
      setDragging(true);
      frame.current?.setPointerCapture?.(event.pointerId);
    }
    setView(panBy(start.view, dx / box.width, dy / box.height));
  };

  const endPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(event.pointerId)) return;
    if (gesture.current?.moved) suppressClick.current = true;
    if (pointers.current.size > 0) startGesture();
    else {
      gesture.current = null;
      setDragging(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const step = PAN_STEP;
    const actions: Record<string, () => View> = {
      ArrowLeft: () => panBy(view, step, 0),
      ArrowRight: () => panBy(view, -step, 0),
      ArrowUp: () => panBy(view, 0, step),
      ArrowDown: () => panBy(view, 0, -step),
      "+": () => zoomAt(view, view.scale * ZOOM_STEP),
      "=": () => zoomAt(view, view.scale * ZOOM_STEP),
      "-": () => zoomAt(view, view.scale / ZOOM_STEP),
      "0": () => FIT,
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    setView(action());
  };

  const zoomPercent = Math.round(view.scale * 100);

  return (
    <div className="space-y-2">
      <div
        ref={frame}
        role="group"
        aria-label={label}
        aria-describedby={helpId}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onClickCapture={(event) => {
          if (!suppressClick.current) return;
          suppressClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
        onFocus={(event) => {
          const id = (event.target as HTMLElement).closest<HTMLElement>("[data-marker]")?.dataset.marker;
          const marker = markers.find((m) => m.id === id);
          if (marker) setView((current) => reveal(current, marker.u, marker.v));
        }}
        className={`relative mx-auto overflow-hidden rounded-panel border border-ff-border bg-ff-elevated select-none ${
          view.scale > 1 ? (dragging ? "cursor-grabbing" : "cursor-grab") : ""
        }`}
        style={{
          aspectRatio: `${w} / ${h}`,
          width: `min(100%, calc(${maxHeight} * ${ratio}))`,
          // At full view, vertical swipes scroll the page; once zoomed, the map takes the drag.
          touchAction: view.scale > 1 ? "none" : "pan-y",
        }}
      >
        <div
          aria-hidden="true"
          data-testid="map-art"
          className={`absolute inset-0 origin-top-left ${dragging ? "" : "motion-safe:transition-transform motion-safe:duration-200"}`}
          style={{ transform: `translate(${-view.x * 100}%, ${-view.y * 100}%) scale(${view.scale})` }}
        >
          <img src={art} alt="" draggable={false} className="pointer-events-none h-full w-full" />
          {overlay && (
            <svg viewBox={viewBox.join(" ")} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
              {overlay}
            </svg>
          )}
        </div>

        <ul aria-label={markersLabel} className="absolute inset-0">
          {markers.map((marker) => {
            const left = marker.u * view.scale - view.x;
            const top = marker.v * view.scale - view.y;
            return (
              <li
                key={marker.id}
                data-marker={marker.id}
                className={`absolute -translate-x-1/2 -translate-y-1/2 ${dragging ? "" : "motion-safe:transition-[left,top] motion-safe:duration-200"}`}
                style={{ left: `${left * 100}%`, top: `${top * 100}%` }}
              >
                {marker.node}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button variant="secondary" onClick={() => zoomBy(ZOOM_STEP)} disabled={view.scale >= 4} aria-label="Zoom in">
          +
        </Button>
        <Button variant="secondary" onClick={() => zoomBy(1 / ZOOM_STEP)} disabled={view.scale <= 1} aria-label="Zoom out">
          −
        </Button>
        <Button variant="secondary" icon="reset" onClick={() => setView(clampView(FIT))} disabled={view.scale === 1}>
          Fit map
        </Button>
        <span role="status" className="font-mono text-meta text-ff-muted">
          Zoom {zoomPercent}%
        </span>
      </div>
      <p id={helpId} className="text-center text-caption text-ff-muted">
        Select the map, then use the arrow keys to pan, + and − to zoom, and 0 to fit. Zooming never leaves the page.
      </p>
    </div>
  );
}
