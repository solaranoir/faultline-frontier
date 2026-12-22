import { describe, expect, it } from "vitest";

import { buildLessonActivities } from "../components/lessons/lesson-activities";
import { getLessonCompletion } from "../progress/progress-schema";
import { bounties } from "./bounties";
import {
  getLearningModule,
  getModuleActivities,
  learningPath,
} from "./registry";

/**
 * Completion rule for the Greenhorn warm-ups (decided 2026-12-06, option B):
 * they are offered on their modules and still count as bounties, but never
 * toward a module's completion, so attaching them lowered nobody's progress.
 */

const WARMUPS: Record<string, string> = {
  "duplicate-writes": "challenge-warmup-dedupe",
  // Not a warm-up: the capstone's recovery coordinator (issue 287) replaced
  // the backoff warm-up and stays optional by the same rule, so learners who
  // had completed the capstone keep their completion.
  "distributed-systems-failure-recovery-01": "challenge-recovery-coordinator",
  // Not a warm-up either: Last Dispatch's client challenge replaced the
  // timeout warm-up (issue 325) and stays optional by the same rule.
  "deadlines-and-concurrency": "challenge-last-dispatch",
  // And the Signal Processing Pipeline lab's challenge (issue 322): the lab had
  // no challenge before, so it is optional to keep its completion rule.
  "backpressure-and-failures": "challenge-signal-pipeline",
  // And the Observation Correction Service lab's challenge (issue 338), for
  // the same reason.
  "service-boundaries": "challenge-observation-corrections",
  // And the radio observation relay lab's challenge (issue 329).
  "outbox-and-replay-safety": "challenge-observation-relay",
};

describe("optional warm-up challenges", () => {
  it("are exactly the Phantom POST warm-up and the five lab challenges", () => {
    const optional = Object.fromEntries(
      learningPath
        .filter((module) => module.challenge?.optional)
        .map((module) => [module.lesson.slug, module.challenge!.id]),
    );
    expect(optional).toEqual(WARMUPS);
  });

  it("don't count toward completion; every other challenge still does", () => {
    for (const module of learningPath) {
      const counted = getModuleActivities(module).hasChallenge;
      expect(counted, module.lesson.slug).toBe(
        Boolean(module.challenge) && !(module.lesson.slug in WARMUPS),
      );
    }
  });

  it("leave a learner who finished the lesson, simulation and quiz at 100%", () => {
    for (const slug of Object.keys(WARMUPS)) {
      const module = getLearningModule(slug)!;
      const at = "2026-12-01T00:00:00.000Z";
      const completion = getLessonCompletion(
        {
          lessonCompletedAt: at,
          simulationCompletedAt: at,
          quizAttempts: [{ score: 100, passed: true, completedAt: at }],
          challengeAttempts: [],
        },
        getModuleActivities(module),
      );
      expect(completion, slug).toMatchObject({
        completed: 3,
        total: 3,
        percentage: 100,
      });
    }
  });

  it("are still offered on the module page, labelled optional, and show when passed", () => {
    const module = getLearningModule("duplicate-writes")!;
    const challenge = buildLessonActivities(module, {
      simulationComplete: false,
      quizPassed: false,
      challengePassed: true,
    }).find((activity) => activity.kind === "challenge")!;
    expect(challenge).toMatchObject({
      title: module.challenge!.title,
      detail: "Optional warm-up · Not counted toward lesson progress",
      complete: true,
    });
  });

  it("are still Greenhorn bounties, apart from the capstone's coordinator", () => {
    for (const ref of Object.keys(WARMUPS).filter(
      (slug) => getLearningModule(slug)!.challenge!.difficulty === "beginner",
    )) {
      expect(
        bounties.find((bounty) => bounty.id === `bounty.challenge.${ref}`),
      ).toMatchObject({
        rank: "greenhorn",
        active: true,
      });
    }
  });
});
