import { getModuleActivities, type LearningModule } from "../content/registry";
import { completionStatus } from "./catalog-filters";
import {
  getLessonCompletion,
  type LessonCompletion,
  type LessonProgress,
  type Progress,
} from "../progress/progress-schema";

/**
 * Pure selectors for the 7.2 home page (#75). They only read existing
 * progress: nothing here records visits or writes storage, so opening a
 * lesson can never change completion.
 *
 * The returning-learner and resume rules follow the 7.2 gate's
 * recommendation (option (a) in #228): both are derived from recorded
 * activity, because nothing records visits. If #228 decides otherwise,
 * `isReturningLearner` and `latestActivity` are the only places to change.
 */

export type TrailEntry = {
  module: LearningModule;
  /** Position in the full registry, from 1. */
  trailNumber: number;
  completion: LessonCompletion;
};

export function trailEntries(modules: readonly LearningModule[], progress: Progress): TrailEntry[] {
  return modules.map((module, index) => ({
    module,
    trailNumber: index + 1,
    completion: getLessonCompletion(progress.lessons[module.lesson.slug], getModuleActivities(module)),
  }));
}

export const isCleared = ({ completion }: TrailEntry) => completionStatus(completion) === "cleared";

export type TrailProgressSummary = { cleared: number; total: number; percentage: number };

/** Every lesson counts, whatever the filters show. Zero-safe. */
export function trailProgress(entries: readonly TrailEntry[]): TrailProgressSummary {
  const total = entries.length;
  const cleared = entries.filter(isCleared).length;
  return { cleared, total, percentage: total === 0 ? 0 : Math.round((cleared / total) * 100) };
}

/** The newest timestamp recorded for a lesson, as epoch milliseconds, or 0. */
export function latestActivity(lesson: LessonProgress | undefined): number {
  if (!lesson) return 0;
  const stamps = [
    lesson.lessonCompletedAt,
    lesson.simulationCompletedAt,
    ...lesson.quizAttempts.map((attempt) => attempt.completedAt),
    ...(lesson.challengeAttempts ?? []).map((attempt) => attempt.completedAt),
    ...(lesson.labRuns ?? []).map((run) => run.completedAt),
  ];
  return Math.max(0, ...stamps.map((stamp) => (stamp ? Date.parse(stamp) || 0 : 0)));
}

/**
 * Returning means any recorded activity on a lesson that still exists, or
 * any expedition run. Progress for lessons no longer in the registry is
 * ignored.
 */
export function isReturningLearner(modules: readonly LearningModule[], progress: Progress): boolean {
  const known = modules.some((module) => latestActivity(progress.lessons[module.lesson.slug]) > 0);
  const expeditions = Object.values(progress.expeditions ?? {}).some((expedition) => expedition.runs.length > 0);
  return known || expeditions;
}

export type MissionState =
  | { kind: "empty" }
  | { kind: "first-visit"; next: TrailEntry }
  | { kind: "returning"; next: TrailEntry }
  | { kind: "complete" };

/**
 * What Mission Control offers (contract "Resume"):
 * - no lessons: nothing to start;
 * - every lesson cleared: review the trail;
 * - no activity yet: the first lesson;
 * - otherwise the unfinished lesson worked on most recently, then the first
 *   in-progress lesson in registry order, then the first incomplete one.
 */
export function missionState(
  entries: readonly TrailEntry[],
  progress: Progress,
  returning = isReturningLearner(
    entries.map((entry) => entry.module),
    progress
  )
): MissionState {
  if (entries.length === 0) return { kind: "empty" };
  const unfinished = entries.filter((entry) => !isCleared(entry));
  if (unfinished.length === 0) return { kind: "complete" };
  if (!returning) return { kind: "first-visit", next: entries[0] };

  let latest: TrailEntry | undefined;
  let latestAt = 0;
  for (const entry of unfinished) {
    const at = latestActivity(progress.lessons[entry.module.lesson.slug]);
    if (at > latestAt) [latest, latestAt] = [entry, at];
  }
  const next = latest ?? unfinished.find((entry) => entry.completion.completed > 0) ?? unfinished[0];
  return { kind: "returning", next };
}
