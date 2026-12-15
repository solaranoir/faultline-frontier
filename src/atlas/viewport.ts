import { OVERVIEW_VIEWBOX } from "../content/atlas/territories";
import { TERRITORY_MAP_VIEWBOX } from "../content/atlas/placements";
import type { Placement } from "../content/atlas/schemas";
import type { TerritoryId } from "../content/atlas/territories";

/**
 * Pan and zoom for the atlas map (7.5, #89), as pure functions.
 *
 * The map's frame always has the art's aspect ratio, so the art fills it
 * exactly at scale 1. Positions are fractions of the art (0 to 1). A view
 * is a scale and the offset of the frame's top-left corner, in frames: the
 * art point u shows at frame position `u * scale - offset`. The offset is
 * clamped so the art always covers the frame: no empty edges, and you
 * can't pan the map away.
 */

export type View = { scale: number; x: number; y: number };

export const MIN_SCALE = 1;
export const MAX_SCALE = 4;
export const ZOOM_STEP = 1.5;
/** Arrow keys move the view by this share of the frame. */
export const PAN_STEP = 0.15;

export const FIT: View = { scale: 1, x: 0, y: 0 };

const clampTo = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Keeps the scale in range and the art covering the frame. */
export function clampView({ scale, x, y }: View): View {
  const s = clampTo(scale, MIN_SCALE, MAX_SCALE);
  return { scale: s, x: clampTo(x, 0, s - 1), y: clampTo(y, 0, s - 1) };
}

/** Zooms to `scale`, keeping the art under frame point (fx, fy) where it is. */
export function zoomAt(view: View, scale: number, fx = 0.5, fy = 0.5): View {
  const s = clampTo(scale, MIN_SCALE, MAX_SCALE);
  const ux = (fx + view.x) / view.scale;
  const uy = (fy + view.y) / view.scale;
  return clampView({ scale: s, x: ux * s - fx, y: uy * s - fy });
}

/** Moves the view by (dx, dy) frames: positive moves the art right and down. */
export function panBy(view: View, dx: number, dy: number): View {
  return clampView({ ...view, x: view.x - dx, y: view.y - dy });
}

/** Where art point (u, v) shows in the frame, as fractions; outside 0 to 1 means off-screen. */
export function framePosition(view: View, u: number, v: number): { left: number; top: number } {
  return { left: u * view.scale - view.x, top: v * view.scale - view.y };
}

/** Pans just enough to bring art point (u, v) inside the frame's margin, e.g. when a marker takes focus. */
export function reveal(view: View, u: number, v: number, margin = 0.1): View {
  const { left, top } = framePosition(view, u, v);
  let { x, y } = view;
  if (left < margin) x -= margin - left;
  if (left > 1 - margin) x += left - (1 - margin);
  if (top < margin) y -= margin - top;
  if (top > 1 - margin) y += top - (1 - margin);
  return clampView({ ...view, x, y });
}

export type ViewBox = readonly [number, number, number, number];

/** A territory map point (a placement) in overview units. Territory maps are crops of the overview. */
export function placementToOverview(placement: Pick<Placement, "mapId" | "x" | "y">): [number, number] {
  const [x, y, w, h] = TERRITORY_MAP_VIEWBOX[placement.mapId as TerritoryId];
  return [x + placement.x * w, y + placement.y * h];
}

/** An overview point as a fraction of the overview art. */
export function overviewFraction([px, py]: readonly [number, number]): [number, number] {
  const [x, y, w, h] = OVERVIEW_VIEWBOX;
  return [(px - x) / w, (py - y) / h];
}
