import { labsByLesson } from "../../content/labs";
import { learningPath } from "../../content/registry";
import { newAttemptId } from "../attempt-id";
import { MAX_LAB_RUNS, ProgressSchema, type Progress } from "../progress-schema";

/**
 * A worst-case year (ADR 0004 §8): every module, 40 quiz and 40 challenge
 * attempts each (all wrong, so detail is as large as it gets), and a full lab
 * history. Shared by the size, sync and render budgets.
 */
export function heavyYear(): Progress {
  const time = (n: number) => new Date(Date.UTC(2027, 0, 1) + n * 3_600_000).toISOString();
  let n = 0;
  const lessons: Progress["lessons"] = {};
  for (const module of learningPath) {
    lessons[module.lesson.slug] = {
      lessonCompletedAt: time(n++),
      simulationCompletedAt: time(n++),
      quizAttempts: module.quiz
        ? Array.from({ length: 40 }, () => ({
            id: newAttemptId(),
            score: 75,
            passed: true,
            completedAt: time(n++),
            answers: Object.fromEntries(
              module.quiz!.questions.map((q) => [q.id, { chosen: ["option-b", "option-c"], correct: false }])
            ),
          }))
        : [],
      challengeAttempts: module.challenge
        ? Array.from({ length: 40 }, () => ({
            id: newAttemptId(),
            score: 60,
            passed: false,
            verdict: "rejected",
            completedAt: time(n++),
            tests: Object.fromEntries(module.challenge!.tests.map((t) => [t.id, "failed" as const])),
          }))
        : [],
      labRuns: Array.from({ length: labsByLesson[module.lesson.slug] ? MAX_LAB_RUNS : 0 }, () => ({
        id: newAttemptId(),
        labId: "lab",
        model: { id: "model", version: 1 },
        seed: 12345,
        controls: { retries: 3, backoff: "exponential", timeoutMs: 800 },
        status: "completed" as const,
        goals: { "goal-1": "met" as const, "goal-2": "not-met" as const, "goal-3": "met" as const },
        // Every run saves its lab's assertion outcomes (decision issue 372, item 3).
        ...(labsByLesson[module.lesson.slug]?.assertions.length
          ? {
              assertions: Object.fromEntries(
                labsByLesson[module.lesson.slug].assertions.map((a) => [a.id, "inconclusive" as const])
              ),
            }
          : {}),
        traceHash: "0123abcd",
        workload: "4567cdef",
        completedAt: time(n++),
      })),
    };
  }
  // As saved: the schema trims detail to the 10 most recent attempts.
  return ProgressSchema.parse({ version: 1, lessons });
}
