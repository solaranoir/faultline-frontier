import { describe, expect, it } from "vitest";

import { getModuleActivities, learningPath } from "../content/registry";
import { EMPTY_PROGRESS, type LessonProgress, type Progress } from "../progress/progress-schema";
import { isReturningLearner, latestActivity, missionState, trailEntries, trailProgress } from "./selectors";

const at = (day: number) => `2026-12-${String(day).padStart(2, "0")}T12:00:00.000Z`;
const lesson = (fields: Partial<LessonProgress>): LessonProgress => ({ quizAttempts: [], challengeAttempts: [], ...fields });

/** Every milestone a module offers, done on `day`. */
function cleared(index: number, day = 1): [string, LessonProgress] {
  const module = learningPath[index];
  const activities = getModuleActivities(module);
  return [
    module.lesson.slug,
    lesson({
      lessonCompletedAt: at(day),
      simulationCompletedAt: activities.hasSimulation ? at(day) : undefined,
      quizAttempts: activities.hasQuiz ? [{ score: 100, passed: true, completedAt: at(day) }] : [],
      challengeAttempts: activities.hasChallenge
        ? [{ score: 100, passed: true, verdict: "passed", completedAt: at(day) }]
        : [],
    }),
  ];
}

const progress = (lessons: Record<string, LessonProgress>, extra: Partial<Progress> = {}): Progress => ({
  ...EMPTY_PROGRESS,
  lessons,
  ...extra,
});

const slug = (index: number) => learningPath[index].lesson.slug;
const state = (p: Progress) => missionState(trailEntries(learningPath, p), p);

describe("trailProgress", () => {
  it("counts every lesson and is zero-safe", () => {
    expect(trailProgress(trailEntries(learningPath, EMPTY_PROGRESS))).toEqual({
      cleared: 0,
      total: learningPath.length,
      percentage: 0,
    });
    expect(trailProgress([])).toEqual({ cleared: 0, total: 0, percentage: 0 });
  });

  it("rounds the percentage from the same counts the text shows", () => {
    const p = progress(Object.fromEntries([cleared(0), cleared(1), cleared(2)]));
    const summary = trailProgress(trailEntries(learningPath, p));
    expect(summary.cleared).toBe(3);
    expect(summary.percentage).toBe(Math.round((3 / learningPath.length) * 100));
  });

  it("grows its total when a lesson is added to the registry", () => {
    const more = [...learningPath, learningPath[0]];
    expect(trailProgress(trailEntries(more, EMPTY_PROGRESS)).total).toBe(learningPath.length + 1);
  });
});

describe("missionState", () => {
  it("first visit: start the first lesson", () => {
    expect(state(EMPTY_PROGRESS)).toMatchObject({ kind: "first-visit", next: { trailNumber: 1 } });
  });

  it("returning: resumes the unfinished lesson worked on most recently", () => {
    const p = progress({
      [slug(3)]: lesson({ lessonCompletedAt: at(2) }),
      [slug(8)]: lesson({ quizAttempts: [{ score: 40, passed: false, completedAt: at(5) }] }),
    });
    expect(state(p)).toMatchObject({ kind: "returning", next: { module: { lesson: { slug: slug(8) } } } });
  });

  it("returning: skips cleared lessons even when they are the newest activity", () => {
    const p = progress(Object.fromEntries([cleared(0, 9), [slug(5), lesson({ lessonCompletedAt: at(3) })]]));
    expect(state(p)).toMatchObject({ kind: "returning", next: { module: { lesson: { slug: slug(5) } } } });
  });

  it("returning with only cleared lessons: the first incomplete lesson", () => {
    const p = progress(Object.fromEntries([cleared(0), cleared(1)]));
    expect(state(p)).toMatchObject({ kind: "returning", next: { trailNumber: 3 } });
  });

  it("ignores stale or unknown lesson ids in saved progress", () => {
    const p = progress({ "retired-lesson": lesson({ lessonCompletedAt: at(7) }) });
    expect(isReturningLearner(learningPath, p)).toBe(false);
    expect(state(p).kind).toBe("first-visit");
  });

  it("counts an expedition run as returning", () => {
    const p = progress({}, {
      expeditions: {
        "land-office": {
          runs: [{ stageId: "stage-1", version: "a".repeat(64), passed: false, verdict: "failed", completedAt: at(4) }],
        },
      },
    });
    expect(state(p)).toMatchObject({ kind: "returning", next: { trailNumber: 1 } });
  });

  it("all cleared: review the trail", () => {
    const p = progress(Object.fromEntries(learningPath.map((_, index) => cleared(index))));
    expect(state(p)).toEqual({ kind: "complete" });
  });

  it("empty curriculum: no lesson to offer", () => {
    expect(missionState([], EMPTY_PROGRESS)).toEqual({ kind: "empty" });
  });
});

describe("latestActivity", () => {
  it("takes the newest timestamp across every kind of attempt", () => {
    expect(
      latestActivity(
        lesson({
          lessonCompletedAt: at(1),
          quizAttempts: [{ score: 10, passed: false, completedAt: at(3) }],
          challengeAttempts: [{ score: 0, passed: false, verdict: "failed", completedAt: at(6) }],
        })
      )
    ).toBe(Date.parse(at(6)));
    expect(latestActivity(undefined)).toBe(0);
  });
});
