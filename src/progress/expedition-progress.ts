import { expeditionTests } from "../content/expeditions/concepts";
import type { CompletedExpeditionRun } from "../schemas/expedition-run";
import type { ExpeditionRun, Progress } from "./progress-schema";

/**
 * Expedition results in progress (#180). Pure, and light: the trail page and
 * the Marshal's Log use these without loading the expedition content.
 */

/** An expedition's stage IDs, in order. */
export function expeditionStages(slug: string): string[] {
  return [...new Set(Object.values(expeditionTests[slug] ?? {}).map((t) => t.stageId))];
}

/** Stages with a passing run, in stage order. With a version, only runs graded against it count. */
export function passedStages(progress: Progress, slug: string, version?: string): string[] {
  const passed = new Set(
    (progress.expeditions?.[slug]?.runs ?? [])
      .filter((run) => run.passed && (version === undefined || run.version === version))
      .map((run) => run.stageId)
  );
  return expeditionStages(slug).filter((id) => passed.has(id));
}

/** The record of a graded run: outcomes by test, never the learner's files. */
export function expeditionRunRecord(run: CompletedExpeditionRun, version: string): ExpeditionRun {
  return {
    stageId: run.stageId,
    version,
    passed: run.verdict === "accepted",
    verdict: run.verdict,
    completedAt: run.completedAt,
    tests: Object.fromEntries(run.tests.map((t) => [t.testId, t.outcome])),
  };
}
