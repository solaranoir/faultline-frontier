import { useId, useRef, type Ref } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { destinationPath, destinations, territoryPath, type Destination } from "../../atlas/destinations";
import {
  DEFAULT_DIRECTORY_FILTERS,
  directoryFiltersToParams,
  filterDestinations,
  isDefaultDirectoryFilters,
  KIND_LABELS,
  parseDirectoryFilters,
  type DestinationKind,
  type DirectoryFilters,
} from "../../atlas/directory-filters";
import { destinationStatus, territoryProgress, territoryProgressText, type AtlasProgress } from "../../atlas/selectors";
import { territories, type TerritoryId } from "../../content/atlas/territories";
import { STATUS_LABELS, type CompletionStatus } from "../../home/catalog-filters";
import { useProgress } from "../../progress/ProgressProvider";
import { Breadcrumb } from "../ui/Breadcrumb";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { PageMain } from "../ui/layout";
import { useDocumentTitle } from "../ui/use-document-title";
import { DestinationStatusLabel, ProgressUnavailableNotice } from "./AtlasStatus";

const CONTROL = "min-h-11 w-full min-w-0 rounded-control border border-ff-border bg-ff-elevated px-3 py-2 text-control font-normal";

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
      <Breadcrumb items={[{ label: "Trail", to: "/" }, { label: "Frontier Directory" }]} />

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

type FilterControlsProps = {
  filters: DirectoryFilters;
  /** The status filter only shows when progress is known. */
  showStatus: boolean;
  onChange: (filters: DirectoryFilters, typing?: boolean) => void;
  onReset: () => void;
  searchRef: Ref<HTMLInputElement>;
};

function DirectoryFilterControls({ filters, showStatus, onChange, onReset, searchRef }: FilterControlsProps) {
  const id = useId();
  return (
    <div role="search" aria-label="Filter the directory" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-end">
      <div className="space-y-1 sm:col-span-2 lg:col-span-1">
        <label htmlFor={`${id}-q`} className="block text-caption font-semibold">
          Search destinations
        </label>
        <input
          id={`${id}-q`}
          ref={searchRef}
          type="search"
          value={filters.query}
          onChange={(event) => onChange({ ...filters, query: event.target.value }, true)}
          className={CONTROL}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor={`${id}-territory`} className="block text-caption font-semibold">
          Territory
        </label>
        <select
          id={`${id}-territory`}
          value={filters.territory}
          onChange={(event) => onChange({ ...filters, territory: event.target.value as DirectoryFilters["territory"] })}
          className={CONTROL}
        >
          <option value="all">All territories</option>
          {territories.map((territory) => (
            <option key={territory.id} value={territory.id}>
              {territory.title}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor={`${id}-kind`} className="block text-caption font-semibold">
          Kind
        </label>
        <select
          id={`${id}-kind`}
          value={filters.kind}
          onChange={(event) => onChange({ ...filters, kind: event.target.value as "all" | DestinationKind })}
          className={CONTROL}
        >
          <option value="all">Missions and labs</option>
          {(Object.keys(KIND_LABELS) as DestinationKind[]).map((kind) => (
            <option key={kind} value={kind}>
              {KIND_LABELS[kind]}
            </option>
          ))}
        </select>
      </div>
      {showStatus && (
        <div className="space-y-1">
          <label htmlFor={`${id}-status`} className="block text-caption font-semibold">
            Mission status
          </label>
          <select
            id={`${id}-status`}
            value={filters.status}
            onChange={(event) => onChange({ ...filters, status: event.target.value as "all" | CompletionStatus })}
            className={CONTROL}
          >
            <option value="all">Any status</option>
            {(Object.keys(STATUS_LABELS) as CompletionStatus[]).map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>
      )}
      <Button variant="secondary" icon="reset" onClick={onReset} className="sm:col-span-2 sm:justify-self-start lg:col-span-1">
        Reset filters
      </Button>
    </div>
  );
}
