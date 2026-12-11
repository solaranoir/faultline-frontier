import { useId, type Ref } from "react";

import {
  categoryLabel,
  STATUS_LABELS,
  type CatalogFilters,
  type CompletionStatus,
} from "../../home/catalog-filters";
import { Button } from "../ui/Button";

type LessonFiltersProps = {
  filters: CatalogFilters;
  categories: readonly string[];
  /** `typing` marks a search keystroke, so the URL is replaced rather than pushed. */
  onChange: (filters: CatalogFilters, typing?: boolean) => void;
  onReset: () => void;
  searchRef?: Ref<HTMLInputElement>;
};

const CONTROL = "min-h-11 w-full min-w-0 rounded-control border border-ff-border bg-ff-elevated px-3 py-2 text-control font-normal";

/**
 * Search, category and status for the trail (#77). Native controls, each
 * with a visible label; changing one never moves focus.
 */
export function LessonFilters({ filters, categories, onChange, onReset, searchRef }: LessonFiltersProps) {
  const id = useId();
  return (
    <div role="search" aria-label="Filter the trail" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto] lg:items-end">
      <div className="space-y-1 sm:col-span-2 lg:col-span-1">
        <label htmlFor={`${id}-q`} className="block text-caption font-semibold">
          Search lessons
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
        <label htmlFor={`${id}-category`} className="block text-caption font-semibold">
          Category
        </label>
        <select
          id={`${id}-category`}
          value={filters.category}
          onChange={(event) => onChange({ ...filters, category: event.target.value })}
          className={CONTROL}
        >
          <option value="all">All categories</option>
          {categories.map((category) => (
            <option key={category} value={category}>
              {categoryLabel(category)}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label htmlFor={`${id}-status`} className="block text-caption font-semibold">
          Status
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

      <Button variant="secondary" icon="reset" onClick={onReset} className="sm:col-span-2 sm:justify-self-start lg:col-span-1">
        Reset filters
      </Button>
    </div>
  );
}
