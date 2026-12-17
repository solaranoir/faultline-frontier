import { Link } from "react-router-dom";

import type { Destination } from "../../atlas/destinations";
import { destinationStatus, labRunCount, type AtlasProgress } from "../../atlas/selectors";
import { DestinationStatusLabel } from "./AtlasStatus";
import { DestinationBriefing } from "./DestinationBriefing";

type DestinationListProps = {
  destinations: readonly Destination[];
  atlas: AtlasProgress;
  selectedId?: string;
  /** Below 1024px the selected destination's briefing opens inline, under its item (freeze 17). */
  inline: boolean;
  /** The URL for selecting a destination, or for clearing the selection. */
  selectHref: (nodeId?: string) => string;
};

/**
 * Destinations in trail order. Each item is a link that selects the
 * destination (selection lives in the URL, so back and forward restore it).
 */
export function DestinationList({ destinations, atlas, selectedId, inline, selectHref }: DestinationListProps) {
  return (
    <ul className="space-y-2">
      {destinations.map((destination) => {
        const selected = destination.nodeId === selectedId;
        const status = destinationStatus(destination, atlas);
        const runs = destination.kind === "lab" ? labRunCount(destination, atlas) : undefined;
        return (
          <li key={destination.nodeId} className="min-w-0">
            <Link
              to={selectHref(destination.nodeId)}
              aria-current={selected ? "true" : undefined}
              preventScrollReset
              className={`flex min-h-11 min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-control border px-3 py-2 no-underline hover:border-ff-accent ${
                selected ? "border-ff-accent bg-ff-selected" : "border-ff-border bg-ff-surface"
              }`}
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <span className="font-mono text-meta text-ff-muted">{String(destination.trailNumber).padStart(2, "0")} </span>
                <span className="font-semibold text-ff-text">{destination.title}</span>
              </span>
              {status && <DestinationStatusLabel status={status} />}
              {runs !== undefined && runs > 0 && (
                <span className="text-caption text-ff-muted">{runs === 1 ? "Run once" : `Run ${runs} times`}</span>
              )}
            </Link>
            {inline && selected && (
              <div className="mt-2 rounded-panel border border-ff-border bg-ff-elevated p-4">
                <DestinationBriefing destination={destination} atlas={atlas} level={3} closeTo={selectHref()} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
