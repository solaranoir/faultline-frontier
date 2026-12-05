import { describe, expect, it } from "vitest";

import {
  getChallenge,
  getLearningModule,
  getNextModule,
  learningModules,
  learningPath,
} from "./registry";

const coreSlugs = [
  "circuit-breaker-recovery",
  "graceful-degradation",
  "duplicate-writes",
  "taskgroup",
  "to-thread",
  "context-vars",
];

describe("content registry", () => {
  it("starts the trail with the six core lessons in order", () => {
    expect(
      learningPath.slice(0, 6).map((module) => module.lesson.slug)
    ).toEqual(coreSlugs);
  });

  it("has unique lesson slugs", () => {
    const slugs = learningPath.map((module) => module.lesson.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(Object.keys(learningModules)).toHaveLength(slugs.length);
  });

  it.each(learningPath.map((module) => [module.lesson.slug, module]))(
    "%s is published and links its own simulation and quiz",
    (_slug, module) => {
      expect(module.lesson.published).toBe(true);
      expect(module.simulation).toBeDefined();
      expect(module.quiz).toBeDefined();
      expect(module.lesson.simulationId).toBe(module.simulation!.id);
      expect(module.lesson.quizId).toBe(module.quiz!.id);
    }
  );

  it("finds the circuit-breaker module", () => {
    const slug = "circuit-breaker-recovery";
    const module = getLearningModule(slug);

    expect(module?.lesson.slug).toBe(slug);
    expect(module?.simulation).toBeDefined();
    expect(module?.quiz).toBeDefined();
  });

  it("returns undefined for an unknown lesson", () => {
    expect(getLearningModule("unknown")).toBeUndefined();
  });

  it("does not resolve inherited object keys as lessons", () => {
    expect(getLearningModule("constructor")).toBeUndefined();
    expect(getLearningModule("__proto__")).toBeUndefined();
  });

  it("finds the next module and ends after the last", () => {
    expect(getNextModule("circuit-breaker-recovery")?.lesson.slug).toBe(
      "graceful-degradation"
    );
    const last = learningPath[learningPath.length - 1].lesson.slug;
    expect(getNextModule(last)).toBeUndefined();
    expect(getNextModule("unknown")).toBeUndefined();
  });

  it("looks up challenges by id", () => {
    expect(getChallenge("challenge-stale-marshal")?.title).toBe(
      "The Proving Grounds: Fenced State Store"
    );
    expect(getChallenge("missing")).toBeUndefined();
  });

  it("links lesson challenge ids to registered challenges", () => {
    for (const module of learningPath) {
      if (module.challenge) {
        expect(module.lesson.codingChallengeId).toBe(module.challenge.id);
      }
    }
  });
});
