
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
});

