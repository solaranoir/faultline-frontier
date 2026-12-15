import type { CompletionStatus } from "../home/catalog-filters";
import { STATUS_LABELS } from "../home/catalog-filters";
import { isTerritoryId, territoriesById, type TerritoryId } from "../content/atlas/territories";
import type { Destination } from "./destinations";
import { destinationStatus, type AtlasProgress } from "./selectors";

/**
 * Frontier Directory search and filters (7.5, #110; routes approved in #348:
 * `/atlas/directory?q=&territory=&kind=&status=`). Pure, so the rules are
 * tested apart from the page; the map's filters (#89) use the same ones.
 *
 * - Search is case-insensitive over the destination's title, its concepts'
 *   titles and its territory's name.
 * - Filters combine with AND. Unknown URL values fall back to "all".
 * - The status filter applies to missions only, and only when progress is
 *   known; it never hides a destination because of a lock.
 */

export type DestinationKind = Destination["kind"];

export type DirectoryFilters = {
  query: string;
  territory: "all" | TerritoryId;
  kind: "all" | DestinationKind;
  status: "all" | CompletionStatus;
};

export const DEFAULT_DIRECTORY_FILTERS: DirectoryFilters = { query: "", territory: "all", kind: "all", status: "all" };

export const KIND_LABELS: Record<DestinationKind, string> = { mission: "Missions", lab: "Labs" };

const isKind = (value: string): value is DestinationKind => value === "mission" || value === "lab";
const isStatus = (value: string): value is CompletionStatus => Object.hasOwn(STATUS_LABELS, value);

export function parseDirectoryFilters(params: URLSearchParams): DirectoryFilters {
  const territory = params.get("territory") ?? "";
  const kind = params.get("kind") ?? "";
  const status = params.get("status") ?? "";
  return {
    query: params.get("q") ?? "",
    territory: isTerritoryId(territory) ? territory : "all",
    kind: isKind(kind) ? kind : "all",
    status: isStatus(status) ? status : "all",
  };
}

/** Only non-default values go in the URL. */
export function directoryFiltersToParams(filters: DirectoryFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.query.trim()) params.set("q", filters.query);
  if (filters.territory !== "all") params.set("territory", filters.territory);
  if (filters.kind !== "all") params.set("kind", filters.kind);
  if (filters.status !== "all") params.set("status", filters.status);
  return params;
}

export const isDefaultDirectoryFilters = (filters: DirectoryFilters) =>
  !filters.query.trim() && filters.territory === "all" && filters.kind === "all" && filters.status === "all";

/** The text a destination is found by. */
export function searchText(destination: Destination): string {
  const territory = territoriesById.get(destination.territoryId)?.title ?? destination.territoryId;
  return [destination.title, territory, ...destination.concepts.map((concept) => concept.title)].join("\n").toLocaleLowerCase();
}

export function filterDestinations(list: readonly Destination[], filters: DirectoryFilters, atlas: AtlasProgress): Destination[] {
  const needle = filters.query.trim().toLocaleLowerCase();
  const byStatus = filters.status !== "all" && atlas.loadStatus === "loaded";
  return list.filter((destination) => {
    if (needle && !searchText(destination).includes(needle)) return false;
    if (filters.territory !== "all" && destination.territoryId !== filters.territory) return false;
    if (filters.kind !== "all" && destination.kind !== filters.kind) return false;
    if (byStatus && destinationStatus(destination, atlas) !== filters.status) return false;
    return true;
  });
}
