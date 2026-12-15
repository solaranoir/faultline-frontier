import { useId, type Ref } from "react";

import {
  KIND_LABELS,
  type DestinationKind,
  type DirectoryFilters,
} from "../../atlas/directory-filters";
import { territories } from "../../content/atlas/territories";
import {
  STATUS_LABELS,
  type CompletionStatus,
} from "../../home/catalog-filters";
import { Button } from "../ui/Button";

const CONTROL =
  "min-h-11 w-full min-w-0 rounded-control border border-ff-border bg-ff-elevated px-3 py-2 text-control font-normal";

/** Search and filters shared by the Frontier Directory and the territory view (P5-04-08, P5-05-08). */
type FilterControlsProps = {
  filters: DirectoryFilters;
  /** The status filter only shows when progress is known. */
  showStatus: boolean;
  /** The territory view filters within one territory, so it hides this one. */
  showTerritory?: boolean;
  label?: string;
  onChange: (filters: DirectoryFilters, typing?: boolean) => void;
  onReset: () => void;
  searchRef: Ref<HTMLInputElement>;
};

export function DirectoryFilterControls({
  filters,
  showStatus,
  showTerritory = true,
  label = "Filter the directory",
  onChange,
  onReset,
  searchRef,
}: FilterControlsProps) {
  const id = useId();
  return (
    <div
      role="search"
      aria-label={label}
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-end"
    >
      <div className="space-y-1 sm:col-span-2 lg:col-span-1">
        <label htmlFor={`${id}-q`} className="block text-caption font-semibold">
          Search destinations
        </label>
        <input
          id={`${id}-q`}
          ref={searchRef}
          type="search"
          value={filters.query}
          onChange={(event) =>
            onChange({ ...filters, query: event.target.value }, true)
          }
          className={CONTROL}
        />
      </div>
      {showTerritory && (
        <div className="space-y-1">
          <label
            htmlFor={`${id}-territory`}
            className="block text-caption font-semibold"
          >
            Territory
          </label>
          <select
            id={`${id}-territory`}
            value={filters.territory}
            onChange={(event) =>
              onChange({
                ...filters,
                territory: event.target.value as DirectoryFilters["territory"],
              })
            }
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
      )}
      <div className="space-y-1">
        <label
          htmlFor={`${id}-kind`}
          className="block text-caption font-semibold"
        >
          Kind
        </label>
        <select
          id={`${id}-kind`}
          value={filters.kind}
          onChange={(event) =>
            onChange({
              ...filters,
              kind: event.target.value as "all" | DestinationKind,
            })
          }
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
          <label
            htmlFor={`${id}-status`}
            className="block text-caption font-semibold"
          >
            Mission status
          </label>
          <select
            id={`${id}-status`}
            value={filters.status}
            onChange={(event) =>
              onChange({
                ...filters,
                status: event.target.value as "all" | CompletionStatus,
              })
            }
            className={CONTROL}
          >
            <option value="all">Any status</option>
            {(Object.keys(STATUS_LABELS) as CompletionStatus[]).map(
              (status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ),
            )}
          </select>
        </div>
      )}
      <Button
        variant="secondary"
        icon="reset"
        onClick={onReset}
        className="sm:col-span-2 sm:justify-self-start lg:col-span-1"
      >
        Reset filters
      </Button>
    </div>
  );
}
