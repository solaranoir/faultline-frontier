import { useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { destinationPath, destinations, territoryPath, type Destination } from "../../atlas/destinations";
import {
  DEFAULT_DIRECTORY_FILTERS,
  directoryFiltersToParams,
  filterDestinations,
  isDefaultDirectoryFilters,
  parseDirectoryFilters,
  type DirectoryFilters,
} from "../../atlas/directory-filters";
import { destinationStatus, territoryProgress, territoryProgressText, type AtlasProgress } from "../../atlas/selectors";
import { territories, type TerritoryId } from "../../content/atlas/territories";
import { DirectoryFilterControls } from "./DirectoryFilterControls";
import { useProgress } from "../../progress/ProgressProvider";
import { Breadcrumb } from "../ui/Breadcrumb";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { PageMain } from "../ui/layout";
import { useDocumentTitle } from "../ui/use-document-title";
import { DestinationStatusLabel, ProgressUnavailableNotice } from "./AtlasStatus";

/**
 * The Frontier Directory (P5-05-07, `/atlas/directory`): every destination
 * the map shows, grouped by territory, searchable and filterable, on every
 * device. Filters live in the URL; typing replaces the history entry and the
 * other controls push one. No destination is ever hidden by a lock.
 */
export default function FrontierDirectoryPage() {
  useDocumentTitle("Frontier Directory");
  const { progress, loadStatus } = useProgress();
  const atlas: AtlasProgress = { progress, loadStatus };
  const [params, setParams] = useSearchParams();
  const filters = parseDirectoryFilters(params);
  const visible = filterDestinations(destinations, filters, atlas);
  const search = useRef<HTMLInputElement>(null);

  const update = (next: DirectoryFilters, typing = false) =>
    setParams(directoryFiltersToParams(next), { replace: typing, preventScrollReset: true });
  const reset = () => {
    update(DEFAULT_DIRECTORY_FILTERS);
    search.current?.focus();
  };

  const groups = territories
    .map((territory) => ({ territory, items: visible.filter((d) => d.territoryId === territory.id) }))
    .filter((group) => group.items.length > 0);

  return (
    <PageMain width="wide" className="space-y-8">
      <Breadcrumb items={[{ label: "Trail", to: "/" }, { label: "Atlas", to: "/atlas" }, { label: "Frontier Directory" }]} />

      <header className="space-y-2">
        <h1 className="font-display text-lesson-title font-bold text-ff-heading">Frontier Directory</h1>
        <p className="text-body text-ff-muted">
          Every mission and lab on the Frontier, by territory. Search by title, concept or territory.
        </p>
      </header>

      {loadStatus === "unavailable" && <ProgressUnavailableNotice />}

      <DirectoryFilterControls filters={filters} showStatus={loadStatus === "loaded"} onChange={update} onReset={reset} searchRef={search} />

      <p role="status" className="font-mono text-meta text-ff-muted">
        {visible.length === destinations.length
          ? `Showing all ${destinations.length} destinations`
          : `Showing ${visible.length} of ${destinations.length} destinations`}
      </p>

      {visible.length === 0 ? (
        <div className="space-y-3 rounded-panel border border-ff-border bg-ff-surface p-4">
          <p className="flex items-start gap-2 text-body">
            <Icon name="info" className="mt-1" />
            No destinations match {isDefaultDirectoryFilters(filters) ? "yet" : "these filters"}.
          </p>
          {!isDefaultDirectoryFilters(filters) && (
            <Button variant="secondary" icon="reset" onClick={reset}>
              Show every destination
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-10">
          {groups.map(({ territory, items }) => (
            <TerritoryGroup key={territory.id} id={territory.id} title={territory.title} items={items} atlas={atlas} />
          ))}
        </div>
      )}
    </PageMain>
  );
}

function TerritoryGroup({ id, title, items, atlas }: { id: TerritoryId; title: string; items: Destination[]; atlas: AtlasProgress }) {
  const headingId = `directory-${id}`;
  const counted = territoryProgressText(territoryProgress(itemsInTerritory(id), atlas));
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={headingId} className="font-display text-section font-bold text-ff-heading">
          <Link to={territoryPath(id)} className="hover:text-ff-accent hover:underline">
            {title}
          </Link>
        </h2>
        {counted && <p className="text-caption font-semibold">{counted}</p>}
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {items.map((destination) => (
          <DirectoryEntry key={destination.nodeId} destination={destination} atlas={atlas} />
        ))}
      </ul>
    </section>
  );
}

/** Territory counts always cover the whole territory, whatever the filters show. */
const itemsInTerritory = (id: TerritoryId) => destinations.filter((d) => d.territoryId === id);

function DirectoryEntry({ destination, atlas }: { destination: Destination; atlas: AtlasProgress }) {
  const status = destinationStatus(destination, atlas);
  return (
    <li className="min-w-0 space-y-2 rounded-panel border border-ff-border bg-ff-surface p-4 [overflow-wrap:anywhere]">
      <p className="font-mono text-meta uppercase text-ff-muted">
        {String(destination.trailNumber).padStart(2, "0")} · {destination.kind === "mission" ? "Mission" : "Lab"}
      </p>
      <h3 className="text-card font-semibold">
        <Link to={destination.href} className="hover:text-ff-accent hover:underline">
          {destination.title}
        </Link>
      </h3>
      {destination.concepts.length > 0 && (
        <p className="text-caption text-ff-muted">
          <span className="sr-only">Concepts: </span>
          {destination.concepts.map((concept) => concept.title).join(" · ")}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {status ? <DestinationStatusLabel status={status} /> : <span className="text-caption text-ff-muted">Extra practice</span>}
        <Link
          to={destinationPath(destination)}
          aria-label={`Briefing: ${destination.title}`}
          className="inline-flex min-h-11 items-center text-caption text-ff-accent underline underline-offset-4 hover:decoration-2"
        >
          Briefing
        </Link>
      </div>
    </li>
  );
}
