import { describe, expect, it } from "vitest";

import { labsByLesson } from "../content/labs";
import { learningPath } from "../content/registry";
import { newAttemptId } from "./attempt-id";
import { MAX_LAB_RUNS, ProgressSchema, type Progress } from "./progress-schema";

/**
 * ADR 0004 §8: progress stays under 450 KB in the worst case, 40 attempts at
 * every quiz and challenge in a year, with detail on the 10 most recent.
 */
const BUDGET_BYTES = 450 * 1024;

describe("progress size budget", () => {
  it("stays under 450 KB after a worst-case year", () => {
    // A heavy learner: every module, 40 quiz and 40 challenge attempts each, full lab history.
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
          traceHash: "0123abcd",
          completedAt: time(n++),
        })),
      };
    }
    const bytes = new TextEncoder().encode(JSON.stringify(ProgressSchema.parse({ version: 1, lessons }))).length;
    console.log(`MEASURE progress after a heavy year: ${(bytes / 1024).toFixed(1)} KB (budget 450 KB)`);
    expect(bytes).toBeLessThan(BUDGET_BYTES);
  });
});
