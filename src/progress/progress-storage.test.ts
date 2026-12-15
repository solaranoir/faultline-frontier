
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  loadProgress,
  readProgress,
  saveProgress,
  PROGRESS_STORAGE_KEY,
} from "./progress-storage";

import {
  EMPTY_PROGRESS,
  getBestScore,
  getBestChallengeScore,
  getLessonCompletion,
  MAX_LAB_RUNS,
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

  it("round-trips lab runs and trims an over-long list instead of resetting progress", () => {
    const labRun = (n: number) => ({
      labId: "cache-creek-lab",
      model: { id: "cache-creek", version: 1 },
      seed: 4,
      controls: { serveStale: "yes", poolSize: 50 },
      status: "completed" as const,
      goals: { "no-failures-after-recovery": "met" as const },
      traceHash: "00c0ffee",
      completedAt: new Date(Date.UTC(2026, 11, 5, 0, n)).toISOString(),
    });
    localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        lessons: {
          "cache-creek": {
            lessonCompletedAt: "2026-12-05T00:00:00.000Z",
            quizAttempts: [],
            challengeAttempts: [],
            labRuns: Array.from({ length: MAX_LAB_RUNS + 5 }, (_, n) => labRun(n)),
          },
        },
      })
    );

    const loaded = loadProgress().lessons["cache-creek"];
    expect(loaded.lessonCompletedAt).toBe("2026-12-05T00:00:00.000Z");
    expect(loaded.labRuns).toHaveLength(MAX_LAB_RUNS);
    expect(loaded.labRuns![0]).toEqual(labRun(5)); // the oldest five were dropped
    expect(saveProgress(loadProgress())).toBe(true);
  });

  it("does not count lab runs toward lesson completion", () => {
    const lesson = {
      lessonCompletedAt: "2026-12-05T00:00:00.000Z",
      quizAttempts: [],
      challengeAttempts: [],
    };
    const withRun = {
      ...lesson,
      labRuns: [
        {
          labId: "cache-creek-lab",
          model: { id: "cache-creek", version: 1 },
          seed: 4,
          controls: {},
          status: "completed" as const,
          goals: { a: "met" as const },
          traceHash: "00c0ffee",
          completedAt: "2026-12-05T01:00:00.000Z",
        },
      ],
    };
    const activities = { hasSimulation: true, hasQuiz: true, hasChallenge: true };
    expect(getLessonCompletion(withRun, activities)).toEqual(getLessonCompletion(lesson, activities));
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

describe("progress load status (#348: unknown is not zero)", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("is loaded when nothing has been saved yet, because that really is zero", () => {
    expect(readProgress()).toEqual({ progress: EMPTY_PROGRESS, status: "loaded" });
  });

  it("is loaded when saved progress reads back", () => {
    const progress = { version: 1 as const, lessons: { "circuit-breaker-recovery": { quizAttempts: [], challengeAttempts: [] } } };
    saveProgress(progress);
    expect(readProgress()).toEqual({ progress, status: "loaded" });
  });

  it("is unavailable when the saved progress is malformed or invalid", () => {
    localStorage.setItem(PROGRESS_STORAGE_KEY, "{broken-json");
    expect(readProgress()).toEqual({ progress: EMPTY_PROGRESS, status: "unavailable" });
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ version: 99, lessons: [] }));
    expect(readProgress()).toEqual({ progress: EMPTY_PROGRESS, status: "unavailable" });
  });

  it("is unavailable when storage can't be read at all", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    expect(readProgress()).toEqual({ progress: EMPTY_PROGRESS, status: "unavailable" });
    expect(loadProgress()).toEqual(EMPTY_PROGRESS);
  });
});
