import { describe, expect, it } from "vitest";

import { getEvidence, getEvidenceSince, hasEvidence, labRunMeetsAllGoals } from "./evidence";
import { EMPTY_PROGRESS, type LabRun, type Progress } from "./progress-schema";

const run = (overrides: Partial<LabRun> = {}): LabRun => ({
  labId: "last-item-lab",
  model: { id: "last-item", version: 1 },
  seed: 8,
  controls: { reservation: "conditional" },
  status: "completed",
  goals: { a: "met", b: "met" },
  traceHash: "0badc0de",
  completedAt: "2026-12-05T10:00:00.000Z",
  ...overrides,
});

const progress: Progress = {
  version: 1,
  lessons: {
    "last-item": {
      quizAttempts: [
        { score: 50, passed: false, completedAt: "2026-12-05T09:00:00.000Z" },
        { score: 90, passed: true, completedAt: "2026-12-05T11:00:00.000Z" },
      ],
      challengeAttempts: [
        { score: 100, passed: true, verdict: "accepted", completedAt: "2026-12-05T12:00:00.000Z" },
        { score: 60, passed: false, verdict: "failed", completedAt: "2026-12-05T08:00:00.000Z" },
        { score: 100, passed: true, verdict: "accepted", completedAt: "2026-12-04T12:00:00.000Z" },
      ],
      labRuns: [
        run({ completedAt: "2026-12-05T13:00:00.000Z" }),
        run({ goals: { a: "met", b: "no-data" }, completedAt: "2026-12-05T07:00:00.000Z" }),
        run({ status: "budget-exhausted", goals: { a: "not-evaluated" } }),
      ],
    },
  },
};

describe("activity evidence", () => {
  it("reports passed quiz attempts only", () => {
    expect(getEvidence(progress, "quiz", "last-item")).toEqual([
      { kind: "quiz", ref: "last-item", completedAt: "2026-12-05T11:00:00.000Z" },
    ]);
  });

  it("reports accepted challenge attempts, oldest first", () => {
    expect(getEvidence(progress, "challenge", "last-item").map((e) => e.completedAt)).toEqual([
      "2026-12-04T12:00:00.000Z",
      "2026-12-05T12:00:00.000Z",
    ]);
  });

  it("counts a lab run only when it completed with every goal met", () => {
    expect(getEvidence(progress, "lab", "last-item").map((e) => e.completedAt)).toEqual([
      "2026-12-05T13:00:00.000Z",
    ]);
    expect(labRunMeetsAllGoals(run({ goals: {} }))).toBe(false);
    expect(labRunMeetsAllGoals(run({ goals: { a: "met", b: "not-met" } }))).toBe(false);
    expect(labRunMeetsAllGoals(run({ status: "error" }))).toBe(false);
  });

  it("finds the first completion at or after a time", () => {
    expect(getEvidenceSince(progress, "challenge", "last-item", "2026-12-05T00:00:00.000Z")?.completedAt).toBe(
      "2026-12-05T12:00:00.000Z"
    );
    expect(getEvidenceSince(progress, "challenge", "last-item", "2026-12-05T12:00:00.000Z")).toBeDefined();
    expect(getEvidenceSince(progress, "quiz", "last-item", "2026-12-05T11:00:00.001Z")).toBeUndefined();
  });

  it("treats missing data as no evidence", () => {
    expect(getEvidence(EMPTY_PROGRESS, "lab", "last-item")).toEqual([]);
    expect(hasEvidence(progress, "lab", "cache-creek")).toBe(false);
    const withoutRuns: Progress = {
      version: 1,
      lessons: { "last-item": { quizAttempts: [], challengeAttempts: [] } },
    };
    expect(getEvidence(withoutRuns, "lab", "last-item")).toEqual([]);
    expect(hasEvidence(progress, "quiz", "last-item")).toBe(true);
  });
});
