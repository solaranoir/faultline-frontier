import { describe, expect, it } from "vitest";

import {
  MAX_SOURCE_BYTES,
  ProblemSchema,
  SubmissionRequestSchema,
  SubmissionSchema,
} from "./code-runner";

const identity = {
  submissionId: "5f0c6a3e-9c1f-4d61-8f3e-2b7a1c9d4e10",
  challengeId: "challenge-stale-marshal",
  createdAt: "2026-12-03T18:00:00.000Z",
};

const completed = {
  ...identity,
  status: "completed",
  completedAt: "2026-12-03T18:00:02.000Z",
  verdict: "rejected",
  score: 50,
  pointsEarned: 10,
  pointsPossible: 20,
  tests: [
    {
      testId: "fenced_store_initial_write",
      visibility: "public",
      outcome: "passed",
      pointsEarned: 10,
      pointsPossible: 10,
      durationMs: 3,
    },
    {
      testId: "fenced_store_concurrent_writes",
      visibility: "hidden",
      outcome: "failed",
      pointsEarned: 0,
      pointsPossible: 10,
    },
  ],
  output: { stdout: "", stderr: "", truncated: false },
  limits: { timeLimitSeconds: 5, memoryLimitMb: 128 },
};

describe("SubmissionRequestSchema", () => {
  it("accepts a challenge id and source", () => {
    expect(
      SubmissionRequestSchema.safeParse({
        challengeId: "challenge-stale-marshal",
        source: "class FencedStateStore: ...",
      }).success
    ).toBe(true);
  });

  it("rejects client-supplied limits or tests", () => {
    expect(
      SubmissionRequestSchema.safeParse({
        challengeId: "challenge-stale-marshal",
        source: "",
        timeLimitSeconds: 9999,
      }).success
    ).toBe(false);
  });

  it("measures the source limit in UTF-8 bytes, not characters", () => {
    const multibyte = "é".repeat(MAX_SOURCE_BYTES / 2 + 1);
    expect(multibyte.length).toBeLessThan(MAX_SOURCE_BYTES);
    expect(
      SubmissionRequestSchema.safeParse({
        challengeId: "c",
        source: multibyte,
      }).success
    ).toBe(false);
  });
});

describe("SubmissionSchema", () => {
  it("accepts pending submissions", () => {
    expect(
      SubmissionSchema.safeParse({ ...identity, status: "queued" }).success
    ).toBe(true);
  });

  it("accepts a completed submission", () => {
    expect(SubmissionSchema.safeParse(completed).success).toBe(true);
  });

  it("does not allow hidden tests to carry a message", () => {
    const leaky = structuredClone(completed);
    Object.assign(leaky.tests[1], { message: "expected token 8, got 7" });
    expect(SubmissionSchema.safeParse(leaky).success).toBe(false);
  });

  it("rejects accepted verdicts with failing tests", () => {
    expect(
      SubmissionSchema.safeParse({ ...completed, verdict: "accepted" }).success
    ).toBe(false);
  });

  it("rejects internal errors that report a score", () => {
    expect(
      SubmissionSchema.safeParse({
        ...completed,
        verdict: "internal_error",
        score: 50,
      }).success
    ).toBe(false);
  });

  it("rejects more points earned than possible", () => {
    expect(
      SubmissionSchema.safeParse({ ...completed, pointsEarned: 30 }).success
    ).toBe(false);
  });
});

describe("ProblemSchema", () => {
  it("accepts a rate-limit problem", () => {
    expect(
      ProblemSchema.safeParse({
        type: "rate-limited",
        title: "Too many submissions",
        status: 429,
        retryAfterSeconds: 30,
      }).success
    ).toBe(true);
  });
});
