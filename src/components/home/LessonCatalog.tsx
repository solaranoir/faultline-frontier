import { useRef } from "react";
import { useSearchParams } from "react-router-dom";

import {
  DEFAULT_FILTERS,
  filterEntries,
  filtersToParams,
  parseFilters,
  registryCategories,
  type CatalogFilters,
} from "../../home/catalog-filters";
import type { TrailEntry } from "../../home/selectors";
import { isLessonReady } from "../../content/release";
import { CatalogEmptyState } from "./CatalogEmptyState";
import { LessonCard } from "./LessonCard";
import { LessonFilters } from "./LessonFilters";

/**
 * The trail's controls and cards (#77). Filter state lives in the URL query,
 * so it survives reload and back/forward; typing replaces the history entry
 * and the other controls push one. Cards keep registry order and their
 * registry trail numbers whatever is hidden.
 */
export function LessonCatalog({ entries }: { entries: readonly TrailEntry[] }) {
  const [params, setParams] = useSearchParams();
  const categories = registryCategories(entries);
  const filters = parseFilters(params, categories);
  const visible = filterEntries(entries, filters);

  const update = (next: CatalogFilters, typing = false) =>
    setParams(filtersToParams(next), { replace: typing, preventScrollReset: true });
  const reset = () => update(DEFAULT_FILTERS);
  const search = useRef<HTMLInputElement>(null);
  // The empty state's button disappears once lessons show again, so focus
  // goes to the search box instead of falling back to the page.
  const resetFromEmpty = () => {
    reset();
    search.current?.focus();
  };

  if (entries.length === 0) return <CatalogEmptyState reason="empty-curriculum" />;

  return (
    <div className="space-y-4">
      <LessonFilters filters={filters} categories={categories} onChange={update} onReset={reset} searchRef={search} />

      <p role="status" className="font-mono text-meta text-ff-muted">
        {visible.length === entries.length
          ? entries.length === 1
            ? "Showing 1 lesson"
            : `Showing all ${entries.length} lessons`
          : `Showing ${visible.length} of ${entries.length} ${entries.length === 1 ? "lesson" : "lessons"}`}
      </p>

      {visible.length === 0 ? (
        <CatalogEmptyState reason="no-matches" onReset={resetFromEmpty} />
      ) : (
        <ol className="grid gap-5 lg:grid-cols-2">
          {visible.map(({ module, trailNumber, completion }) => (
            <li key={module.lesson.slug} className="min-w-0">
              <LessonCard
                lesson={module.lesson}
                trailNumber={trailNumber}
                completion={completion}
                ready={isLessonReady(trailNumber)}
              />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
