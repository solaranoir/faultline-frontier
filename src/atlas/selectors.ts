import { getModuleActivities, learningModules, type LearningModule } from "../content/registry";
import { completionStatus, STATUS_LABELS, type CompletionStatus } from "../home/catalog-filters";
import type { ProgressLoadStatus } from "../progress/progress-storage";
import { getLessonCompletion, type Progress } from "../progress/progress-schema";
import type { Destination } from "./destinations";

/**
 * The atlas's read-only progress adapter (7.5, #110; contract P5-01-06,
 * approved in #348). Pure selectors over existing progress: nothing here
 * writes, so opening the atlas records nothing.
 *
 * - Mission status is the trail's own `completionStatus`.
 * - Unknown is not zero: when progress couldn't be read, every status is
 *   "unknown" and no count is shown.
 * - Territory progress counts unique missions; labs never count.
 * - No competency or mastery score is derived.
 */

export type DestinationStatus = CompletionStatus | "unknown";

export const DESTINATION_STATUS_LABELS: Record<DestinationStatus, string> = {
  ...STATUS_LABELS,
  unknown: "Progress unavailable",
};

export type AtlasProgress = { progress: Progress; loadStatus: ProgressLoadStatus };

type ModuleLookup = (slug: string) => LearningModule | undefined;
const lookup: ModuleLookup = (slug) => (Object.hasOwn(learningModules, slug) ? learningModules[slug] : undefined);

/** A mission's status, or "unknown". Labs have none of their own: see `labRunCount`. */
export function missionStatus(lessonSlug: string, { progress, loadStatus }: AtlasProgress, modules: ModuleLookup = lookup): DestinationStatus {
  if (loadStatus !== "loaded") return "unknown";
  const module = modules(lessonSlug);
  if (!module) return "unknown";
  return completionStatus(getLessonCompletion(progress.lessons[lessonSlug], getModuleActivities(module)));
}

/** Recorded runs of a lab, or undefined when progress is unknown. Optional history, never a score. */
export function labRunCount(destination: Extract<Destination, { kind: "lab" }>, { progress, loadStatus }: AtlasProgress): number | undefined {
  if (loadStatus !== "loaded") return undefined;
  return (progress.lessons[destination.lessonSlug]?.labRuns ?? []).filter((run) => run.labId === destination.labId).length;
}

export type TerritoryProgress =
  /** Progress couldn't be read: show "Progress unavailable", never a count. */
  | { kind: "unavailable" }
  /** No missions to count: show no count at all, never "0 of 0". */
  | { kind: "empty" }
  | { kind: "counted"; cleared: number; total: number };

/**
 * Cleared missions out of all missions among `destinations`. Each lesson
 * counts once, however many times it appears; labs are never counted.
 */
export function territoryProgress(destinations: readonly Destination[], atlas: AtlasProgress, modules: ModuleLookup = lookup): TerritoryProgress {
  if (atlas.loadStatus !== "loaded") return { kind: "unavailable" };
  const lessons = [...new Set(destinations.filter((d) => d.kind === "mission").map((d) => d.lessonSlug))];
  if (lessons.length === 0) return { kind: "empty" };
  const cleared = lessons.filter((slug) => missionStatus(slug, atlas, modules) === "cleared").length;
  return { kind: "counted", cleared, total: lessons.length };
}

/** The status a destination shows: its mission's status; a lab shows none. */
export function destinationStatus(destination: Destination, atlas: AtlasProgress, modules: ModuleLookup = lookup): DestinationStatus | undefined {
  return destination.kind === "mission" ? missionStatus(destination.lessonSlug, atlas, modules) : undefined;
}

/** "3 of 7 missions cleared", "Progress unavailable", or nothing for a territory with no missions. */
export function territoryProgressText(progress: TerritoryProgress): string | undefined {
  if (progress.kind === "unavailable") return DESTINATION_STATUS_LABELS.unknown;
  if (progress.kind === "empty") return undefined;
  return `${progress.cleared} of ${progress.total} ${progress.total === 1 ? "mission" : "missions"} cleared`;
}

export type RouteProgress = { kind: "unavailable" } | { kind: "counted"; cleared: number; total: number };

/**
 * An Atlas Route's progress: its required missions only, each once.
 * Supplementary labs never count (freeze 21).
 */
export function routeProgress(route: { required: readonly { lessonSlug: string }[] }, atlas: AtlasProgress, modules: ModuleLookup = lookup): RouteProgress {
  if (atlas.loadStatus !== "loaded") return { kind: "unavailable" };
  const lessons = [...new Set(route.required.map((step) => step.lessonSlug))];
  const cleared = lessons.filter((slug) => missionStatus(slug, atlas, modules) === "cleared").length;
  return { kind: "counted", cleared, total: lessons.length };
}

export function routeProgressText(progress: RouteProgress): string {
  if (progress.kind === "unavailable") return DESTINATION_STATUS_LABELS.unknown;
  return `${progress.cleared} of ${progress.total} required missions cleared`;
}
