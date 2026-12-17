import { Link } from "react-router-dom";

import type { Destination } from "../../atlas/destinations";
import { DESTINATION_STATUS_LABELS, type DestinationStatus } from "../../atlas/selectors";
import { Icon } from "../ui/Icon";

const FOCUS = "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ff-focus";

/** A territory on the overview: a labelled pin that selects it (never navigates by zooming). */
/**
 * A territory's name pill. Near the frame's left or right edge it shifts
 * inward (u is the anchor's position across the art, 0 to 1), so a long name
 * isn't cut off on narrow screens.
 */
export function TerritoryMarker({ title, to, selected, u = 0.5 }: { title: string; to: string; selected: boolean; u?: number }) {
  const inward = u > 0.75 ? "-translate-x-[40%]" : u < 0.25 ? "translate-x-[40%]" : "";
  return (
    <Link
      to={to}
      preventScrollReset
      draggable={false}
      aria-current={selected ? "true" : undefined}
      className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 px-3 py-1 ${inward} text-caption font-semibold whitespace-nowrap no-underline shadow-md ${FOCUS} ${
        selected ? "border-ff-focus bg-ff-selected text-ff-text" : "border-ff-heading bg-ff-surface text-ff-text hover:bg-ff-selected"
      }`}
    >
      {title}
    </Link>
  );
}

type DestinationMarkerProps = {
  destination: Destination;
  status?: DestinationStatus;
  to: string;
  selected: boolean;
  /** Where the marker sits on the art (0 to 1), so its label can open inward at the edges. */
  u?: number;
  v?: number;
};

/** Label placement: inward from the frame's edges, centred elsewhere. */
function labelPosition(u: number, v: number): string {
  const horizontal = u < 0.25 ? "left-0" : u > 0.75 ? "right-0" : "left-1/2 -translate-x-1/2";
  const vertical = v > 0.8 ? "bottom-full" : "top-full";
  return `${horizontal} ${vertical}`;
}

/**
 * A destination pin: a circle for a mission, a diamond for a lab, with the
 * status as an icon and in its name, never colour alone. The title shows on
 * hover, focus and selection; it is always in the accessible name.
 */
export function DestinationMarker({ destination, status, to, selected, u = 0.5, v = 0.5 }: DestinationMarkerProps) {
  const kind = destination.kind === "mission" ? "Mission" : "Lab";
  const name = [destination.title, kind, status ? DESTINATION_STATUS_LABELS[status] : undefined].filter(Boolean).join(", ");
  const icon = status === "cleared" ? "check" : status === "in-progress" ? "clock" : undefined;
  return (
    <Link
      to={to}
      preventScrollReset
      aria-label={name}
      aria-current={selected ? "true" : undefined}
      className={`group relative flex size-11 items-center justify-center rounded-full no-underline ${FOCUS}`}
    >
      <span
        aria-hidden="true"
        className={`flex size-6 items-center justify-center border-2 shadow-md ${destination.kind === "lab" ? "rotate-45 rounded-[4px]" : "rounded-full"} ${
          selected ? "border-ff-focus bg-ff-accent text-ff-accent-foreground" : "border-ff-background bg-ff-text text-ff-background group-hover:bg-ff-accent"
        }`}
      >
        {icon && <Icon name={icon} className={`size-3.5 ${destination.kind === "lab" ? "-rotate-45" : ""}`} />}
      </span>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute z-10 w-max max-w-48 ${labelPosition(u, v)} rounded-control border border-ff-border bg-ff-surface px-2 py-1 text-center text-meta font-semibold text-ff-text shadow-md ${
          selected ? "block" : "hidden group-hover:block group-focus-visible:block"
        }`}
      >
        {destination.title}
      </span>
    </Link>
  );
}

/** A numbered stop on the selected Atlas Route's overlay. */
export function RouteStopMarker({ number, title, to }: { number: number; title: string; to: string }) {
  return (
    <Link
      to={to}
      draggable={false}
      aria-label={`Stop ${number}: ${title}`}
      className={`flex size-11 items-center justify-center rounded-full no-underline ${FOCUS}`}
    >
      <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-full border-2 border-ff-background bg-ff-heading font-mono text-meta font-bold text-ff-background shadow-md">
        {number}
      </span>
    </Link>
  );
}
