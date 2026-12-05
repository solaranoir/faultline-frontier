import type { LabRun, Progress } from "./progress-schema";

/**
 * Verifiable completions, for the Bounty Board (ADR 0003 §1).
 *
 * Pure: reads a progress record and reports what it proves. Missing or
 * unknown data is "no evidence", never a failure.
 */

export type EvidenceKind = "challenge" | "lab" | "quiz";

export type Evidence = {
  kind: EvidenceKind;
  /** The lesson slug. */
  ref: string;
  completedAt: string;
};

/** Every goal judged, and every one met. */
export function labRunMeetsAllGoals(run: LabRun): boolean {
  const outcomes = Object.values(run.goals);
  return (
    run.status === "completed" &&
    outcomes.length > 0 &&
    outcomes.every((outcome) => outcome === "met")
  );
}

/** Completions of one activity, oldest first. */
export function getEvidence(progress: Progress, kind: EvidenceKind, ref: string): Evidence[] {
  const lesson = progress.lessons[ref];
  if (!lesson) return [];

  let times: string[];
  switch (kind) {
    case "challenge":
      times = (lesson.challengeAttempts ?? [])
        .filter((attempt) => attempt.passed)
        .map((attempt) => attempt.completedAt);
      break;
    case "quiz":
      times = (lesson.quizAttempts ?? [])
        .filter((attempt) => attempt.passed)
        .map((attempt) => attempt.completedAt);
      break;
    case "lab":
      times = (lesson.labRuns ?? []).filter(labRunMeetsAllGoals).map((run) => run.completedAt);
      break;
    default:
      return [];
  }

  return times
    .map((completedAt) => ({ kind, ref, completedAt }))
    .sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt));
}

/** The first completion at or after `since` (an ISO timestamp), if any. */
export function getEvidenceSince(
  progress: Progress,
  kind: EvidenceKind,
  ref: string,
  since: string
): Evidence | undefined {
  const threshold = Date.parse(since);
  return getEvidence(progress, kind, ref).find(
    (evidence) => Date.parse(evidence.completedAt) >= threshold
  );
}

/** Whether the activity has ever been completed (a "familiar" bounty). */
export function hasEvidence(progress: Progress, kind: EvidenceKind, ref: string): boolean {
  return getEvidence(progress, kind, ref).length > 0;
}
