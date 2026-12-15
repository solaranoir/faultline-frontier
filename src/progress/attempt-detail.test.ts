import { describe, expect, it } from "vitest";

import { answerDetail, gradeQuiz } from "../components/quizzes/quiz-utils";
import { learningPath } from "../content/registry";
import type { Quiz } from "../schemas/quiz";
import { newAttemptId } from "./attempt-id";
import { MAX_DETAILED_ATTEMPTS, MAX_LAB_RUNS, ProgressSchema, type Progress } from "./progress-schema";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const at = (minute: number) => new Date(Date.UTC(2027, 0, 1, 0, minute)).toISOString();

describe("attempt IDs", () => {
  it("are RFC 4122 version 4 UUIDs, and unique", () => {
    const ids = Array.from({ length: 500 }, () => newAttemptId());
    for (const id of ids) expect(id).toMatch(UUID);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("come from the random source passed in", () => {
    expect(newAttemptId((bytes) => bytes.fill(0))).toBe("00000000-0000-4000-8000-000000000000");
  });
});

describe("saves from before attempt detail (ADR 0004 §4)", () => {
  const v1: Progress = {
    version: 1,
    lessons: {
      "stale-marshal": {
        lessonCompletedAt: at(1),
        quizAttempts: [{ score: 60, passed: false, completedAt: at(2) }],
        challengeAttempts: [{ score: 100, passed: true, verdict: "accepted", completedAt: at(3) }],
      },
    },
  };

  it("load unchanged, as outcome-only attempts", () => {
    expect(ProgressSchema.parse(JSON.parse(JSON.stringify(v1)))).toEqual(v1);
  });

  it("load alongside new attempts with detail", () => {
    const mixed = structuredClone(v1);
    mixed.lessons["stale-marshal"].quizAttempts.push({
      id: newAttemptId(),
      score: 100,
      passed: true,
      completedAt: at(4),
      answers: { q1: { chosen: ["a"], correct: true } },
    });
    expect(ProgressSchema.parse(mixed)).toEqual(mixed);
  });
});

describe("detail retention", () => {
  it(`keeps per-item detail on the ${MAX_DETAILED_ATTEMPTS} most recent attempts per activity, and every outcome`, () => {
    const attempts = Array.from({ length: MAX_DETAILED_ATTEMPTS + 5 }, (_, index) => ({
      id: newAttemptId(),
      score: 50,
      passed: false,
      completedAt: at(index),
      answers: { q1: { chosen: ["b"], correct: false } },
    }));
    const tests = attempts.map(({ id, score, passed, completedAt }) => ({
      id,
      score,
      passed,
      completedAt,
      verdict: "rejected",
      tests: { "test-a": "failed" as const },
    }));
    const parsed = ProgressSchema.parse({
      version: 1,
      lessons: { x: { quizAttempts: attempts, challengeAttempts: tests } },
    }).lessons.x;

    expect(parsed.quizAttempts).toHaveLength(attempts.length);
    expect(parsed.quizAttempts.slice(0, 5).every((a) => !("answers" in a))).toBe(true);
    expect(parsed.quizAttempts.slice(5).every((a) => a.answers)).toBe(true);
    expect(parsed.quizAttempts[0]).toMatchObject({ id: attempts[0].id, score: 50, completedAt: at(0) });
    expect(parsed.challengeAttempts.slice(0, 5).every((a) => !("tests" in a))).toBe(true);
    expect(parsed.challengeAttempts.slice(5).every((a) => a.tests)).toBe(true);
  });

  it(`keeps lab assertion outcomes and workloads on the ${MAX_DETAILED_ATTEMPTS} most recent runs, and every goal`, () => {
    const runs = Array.from({ length: MAX_LAB_RUNS + 3 }, (_, index) => ({
      id: newAttemptId(),
      labId: "lab",
      model: { id: "m", version: 1 },
      seed: 1,
      controls: {},
      status: "completed" as const,
      goals: { g: "met" as const },
      assertions: { a: "passed" as const },
      traceHash: "0123abcd",
      workload: "4567cdef",
      completedAt: at(index),
    }));
    const parsed = ProgressSchema.parse({ version: 1, lessons: { x: { quizAttempts: [], labRuns: runs } } }).lessons.x.labRuns!;

    expect(parsed).toHaveLength(MAX_LAB_RUNS);
    expect(parsed.every((run) => run.goals.g === "met")).toBe(true);
    const recent = runs.slice(-MAX_DETAILED_ATTEMPTS).map((run) => run.id);
    expect(parsed.filter((run) => "assertions" in run).map((run) => run.id)).toEqual(recent);
    expect(parsed.filter((run) => "workload" in run).map((run) => run.id)).toEqual(recent);
  });
});

describe("answerDetail", () => {
  const quiz = {
    id: "quiz-x",
    title: "x",
    passingScore: 50,
    questions: [
      { id: "single", type: "single-choice", prompt: "p", points: 1, explanation: "e", correctAnswer: "a",
        options: [{ id: "a", text: "A" }, { id: "b", text: "B" }] },
      { id: "multi", type: "multiple-choice", prompt: "p", points: 1, explanation: "e", correctAnswers: ["a", "b"],
        options: [{ id: "a", text: "A" }, { id: "b", text: "B" }, { id: "c", text: "C" }] },
      { id: "tf", type: "true-false", prompt: "p", points: 1, explanation: "e", correctAnswer: false },
    ],
  } as unknown as Quiz;

  it("records what was chosen and whether it was right, for every question type", () => {
    const answers = { single: "b", multi: ["b", "a"], tf: false };
    expect(answerDetail(gradeQuiz(quiz, answers), answers)).toEqual({
      single: { chosen: ["b"], correct: false },
      multi: { chosen: ["b", "a"], correct: true },
      tf: { chosen: ["false"], correct: true },
    });
  });

  it("records an unanswered question as an empty, incorrect choice", () => {
    expect(answerDetail(gradeQuiz(quiz, {}), {}).single).toEqual({ chosen: [], correct: false });
  });

  it("covers every question of a real quiz", () => {
    const real = learningPath.find((module) => module.quiz)!.quiz!;
    const detail = answerDetail(gradeQuiz(real, {}), {});
    expect(Object.keys(detail).sort()).toEqual(real.questions.map((q) => q.id).sort());
  });
});
