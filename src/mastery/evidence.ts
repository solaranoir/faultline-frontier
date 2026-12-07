import type { Progress } from "../progress/progress-schema";

/**
 * Item-level evidence from saved progress (ADR 0004 §4, §6). Pure.
 *
 * Only attempts with per-item detail produce evidence: an outcome-only
 * attempt (saved before #165, or past the detail cap) says nothing about
 * which item was right or wrong, so it is never counted either way.
 */

/** A quiz question, challenge test, lab goal, or expedition test (#180; its slug is the expedition's). */
export type ItemKind = "quiz" | "test" | "goal" | "expedition";

export type ItemEvidence = {
  /** `${slug}/${kind}/${itemId}`: one quiz question, challenge test or lab goal. */
  key: string;
  slug: string;
  kind: ItemKind;
  itemId: string;
  correct: boolean;
  at: string;
  /** The attempt or lab run it came from, when it has an ID. */
  attemptId?: string;
};

export const itemKey = (slug: string, kind: ItemKind, itemId: string) => `${slug}/${kind}/${itemId}`;

/** A challenge test or lab goal: work, rather than a quiz answer. */
export const isPractical = (evidence: Pick<ItemEvidence, "kind">) => evidence.kind !== "quiz";

/** Chronological, with ties broken by item and attempt so the order never depends on input order. */
export function byTime(a: ItemEvidence, b: ItemEvidence): number {
  if (a.at !== b.at) return a.at < b.at ? -1 : 1;
  if (a.key !== b.key) return a.key < b.key ? -1 : 1;
  const aid = a.attemptId ?? "";
  const bid = b.attemptId ?? "";
  if (aid !== bid) return aid < bid ? -1 : 1;
  return Number(a.correct) - Number(b.correct);
}

export function collectEvidence(progress: Progress): ItemEvidence[] {
  const evidence: ItemEvidence[] = [];
  const push = (slug: string, kind: ItemKind, itemId: string, correct: boolean, at: string, attemptId?: string) =>
    evidence.push({ key: itemKey(slug, kind, itemId), slug, kind, itemId, correct, at, ...(attemptId ? { attemptId } : {}) });

  for (const [slug, lesson] of Object.entries(progress.lessons)) {
    for (const attempt of lesson.quizAttempts) {
      for (const [questionId, answer] of Object.entries(attempt.answers ?? {})) {
        push(slug, "quiz", questionId, answer.correct, attempt.completedAt, attempt.id);
      }
    }
    for (const attempt of lesson.challengeAttempts ?? []) {
      for (const [testId, outcome] of Object.entries(attempt.tests ?? {})) {
        // A skipped test says nothing about the learner's work.
        if (outcome === "skipped") continue;
        push(slug, "test", testId, outcome === "passed", attempt.completedAt, attempt.id);
      }
    }
    for (const run of lesson.labRuns ?? []) {
      // Only a run that finished can show a goal met or missed (7.6: a cancelled
      // or budget-exhausted run cannot satisfy completed-run predicates).
      if (run.status !== "completed") continue;
      for (const [goalId, result] of Object.entries(run.goals)) {
        if (result !== "met" && result !== "not-met") continue;
        push(slug, "goal", goalId, result === "met", run.completedAt, run.id);
      }
    }
  }
  for (const [slug, expedition] of Object.entries(progress.expeditions ?? {})) {
    for (const run of expedition.runs) {
      for (const [testId, outcome] of Object.entries(run.tests ?? {})) {
        if (outcome === "skipped") continue;
        push(slug, "expedition", testId, outcome === "passed", run.completedAt, run.id);
      }
    }
  }
  return evidence.sort(byTime);
}
