
import {
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import {
  loadProgress,
  saveProgress,
  PROGRESS_STORAGE_KEY,
} from "./progress-storage";

import {
  EMPTY_PROGRESS,
  getBestScore,
  getBestChallengeScore,
  getLessonCompletion,
} from "./progress-schema";

describe("progress storage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("returns empty progress when storage is empty", () => {
    expect(loadProgress()).toEqual(EMPTY_PROGRESS);
  });

  it("persists and restores progress", () => {
    const progress = {
      version: 1 as const,
      lessons: {
        "circuit-breaker-recovery": {
          lessonCompletedAt: "2026-11-12T02:00:00.000Z",
          quizAttempts: [],
          challengeAttempts: [
            {
              score: 100,
              passed: true,
              verdict: "accepted",
              completedAt: "2026-11-12T02:30:00.000Z",
            },
          ],
        },
      },
    };

    expect(saveProgress(progress)).toBe(true);
    expect(loadProgress()).toEqual(progress);
  });

  it("handles malformed JSON", () => {
    localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      "{broken-json"
    );

    expect(loadProgress()).toEqual(EMPTY_PROGRESS);
  });

  it("rejects incompatible versions", () => {
    localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({ version: 99, lessons: {} })
    );

    expect(loadProgress()).toEqual(EMPTY_PROGRESS);
  });

  it("rejects invalid progress records", () => {
    localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        lessons: {
          example: {
            quizAttempts: [{ score: 200, passed: true }],
          },
        },
      })
    );

    expect(loadProgress()).toEqual(EMPTY_PROGRESS);
  });

  it("calculates the highest quiz score", () => {
    const best = getBestScore({
      challengeAttempts: [],
      quizAttempts: [
        {
          score: 67,
          passed: false,
          completedAt: "2026-11-12T02:00:00.000Z",
        },
        {
          score: 100,
          passed: true,
          completedAt: "2026-11-12T02:05:00.000Z",
        },
        {
          score: 80,
          passed: true,
          completedAt: "2026-11-12T02:10:00.000Z",
        },
      ],
    });

    expect(best).toBe(100);
  });

  it("loads version 1 saves made before challenge tracking", () => {
    localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        lessons: {
          "stale-marshal": {
            lessonCompletedAt: "2026-11-12T02:00:00.000Z",
            quizAttempts: [],
          },
        },
      })
    );

    expect(loadProgress().lessons["stale-marshal"]).toEqual({
      lessonCompletedAt: "2026-11-12T02:00:00.000Z",
      quizAttempts: [],
      challengeAttempts: [],
    });
  });

  it("counts a passed challenge toward completion when the module has one", () => {
    const progress = {
      lessonCompletedAt: "2026-11-12T02:00:00.000Z",
      quizAttempts: [],
      challengeAttempts: [
        { score: 60, passed: false, verdict: "rejected", completedAt: "2026-11-12T02:10:00.000Z" },
        { score: 100, passed: true, verdict: "accepted", completedAt: "2026-11-12T02:20:00.000Z" },
      ],
    };

    const withChallenge = getLessonCompletion(progress, {
      hasSimulation: true,
      hasQuiz: true,
      hasChallenge: true,
    });
    expect(withChallenge).toMatchObject({
      challengePassed: true,
      completed: 2,
      total: 4,
      percentage: 50,
    });

    const withoutChallenge = getLessonCompletion(progress, {
      hasSimulation: true,
      hasQuiz: true,
    });
    expect(withoutChallenge).toMatchObject({ completed: 1, total: 3 });
    expect(getBestChallengeScore(progress)).toBe(100);
    expect(getBestChallengeScore(undefined)).toBeNull();
  });
});
