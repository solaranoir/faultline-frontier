import type { LessonCompletion } from "../progress/progress-schema";
import type { TrailEntry } from "./selectors";

/**
 * Trail search and filters (#77). Pure, so the rules are unit-tested apart
 * from the page. Search, category and status combine with AND; the default
 * shows everything. Filter state lives in the URL query, and unknown values
 * fall back to the default.
 */

export type CompletionStatus = "not-started" | "in-progress" | "cleared";

export const STATUS_LABELS: Record<CompletionStatus, string> = {
  "not-started": "Not started",
  "in-progress": "In progress",
  cleared: "Cleared",
};

/** The one status rule, shared by the cards and the filter. */
export function completionStatus({ completed, total }: LessonCompletion): CompletionStatus {
  if (total > 0 && completed >= total) return "cleared";
  return completed === 0 ? "not-started" : "in-progress";
}

const CATEGORY_LABELS: Record<string, string> = {
  "distributed-systems": "Distributed systems",
  python: "Python",
};

/** One label map for cards and filters; an unlisted category still reads well. */
export const categoryLabel = (category: string) =>
  CATEGORY_LABELS[category] ?? category.replaceAll("-", " ").replace(/^./, (first) => first.toUpperCase());

export type CatalogFilters = {
  query: string;
  /** "all" or a category present in the registry. */
  category: string;
  status: "all" | CompletionStatus;
};

export const DEFAULT_FILTERS: CatalogFilters = { query: "", category: "all", status: "all" };

const isStatus = (value: string): value is CompletionStatus => value in STATUS_LABELS;

export function parseFilters(params: URLSearchParams, categories: readonly string[]): CatalogFilters {
  const category = params.get("category") ?? "";
  const status = params.get("status") ?? "";
  return {
    query: params.get("q") ?? "",
    category: categories.includes(category) ? category : "all",
    status: isStatus(status) ? status : "all",
  };
}

/** Only non-default values go in the URL, so the plain home URL means "everything". */
export function filtersToParams(filters: CatalogFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.query.trim()) params.set("q", filters.query);
  if (filters.category !== "all") params.set("category", filters.category);
  if (filters.status !== "all") params.set("status", filters.status);
  return params;
}

export const isDefault = (filters: CatalogFilters) =>
  !filters.query.trim() && filters.category === "all" && filters.status === "all";

export function filterEntries(entries: readonly TrailEntry[], filters: CatalogFilters): TrailEntry[] {
  const needle = filters.query.trim().toLocaleLowerCase();
  return entries.filter(({ module, completion }) => {
    const { title, summary, category } = module.lesson;
    if (needle && !`${title}\n${summary}`.toLocaleLowerCase().includes(needle)) return false;
    if (filters.category !== "all" && category !== filters.category) return false;
    if (filters.status !== "all" && completionStatus(completion) !== filters.status) return false;
    return true;
  });
}

/** Categories in registry order, each once. */
export const registryCategories = (entries: readonly TrailEntry[]) => [
  ...new Set(entries.map((entry) => entry.module.lesson.category)),
];
