/// <reference types="node" />
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { getLessonCompletion } from "../progress/progress-schema";
import { labsByLesson } from "./labs";
import { getModuleActivities, learningPath } from "./registry";

/**
 * Phase 7 regression guard (#80, tracker P1-34): the redesign must not change
 * a registry ID, an activity, a quiz answer key or a completion rule.
 *
 * `registry-baseline.json` was captured from the pre-redesign baseline (#83,
 * `main` at 824105f; `src/content`, `src/progress` and `src/schemas` were
 * unchanged on phase_7/7.0 when it was written). Modules added later are
 * allowed; changing or removing a baseline entry is not.
 *
 * Only regenerate it for a change an issue explicitly approved:
 *
 *   UPDATE_REGISTRY_BASELINE=1 npx vitest run src/content/registry-baseline.test.ts
 */
const FIXTURE = resolve("src/content/registry-baseline.json");

type Entry = {
  slug: string;
  lessonId: string;
  category: string;
  difficulty: string;
  simulationId: string | null;
  simulationSteps: number | null;
  quizId: string | null;
  questions: { id: string; type: string; answer: unknown }[];
  passingScore: number | null;
  challengeId: string | null;
  labId: string | null;
};

function snapshot(): Entry[] {
  return learningPath.map(({ lesson, simulation, quiz, challenge }) => ({
    slug: lesson.slug,
    lessonId: lesson.id,
    category: lesson.category,
    difficulty: lesson.difficulty,
    simulationId: simulation?.id ?? null,
    simulationSteps: simulation?.steps.length ?? null,
    quizId: quiz?.id ?? null,
    questions: (quiz?.questions ?? []).map((question) => ({
      id: question.id,
      type: question.type,
      answer:
        question.type === "multiple-choice"
          ? [...question.correctAnswers].sort()
          : question.correctAnswer,
    })),
    passingScore: quiz?.passingScore ?? null,
    challengeId: challenge?.id ?? null,
    labId: labsByLesson[lesson.slug]?.id ?? null,
  }));
}

if (process.env.UPDATE_REGISTRY_BASELINE) {
  writeFileSync(FIXTURE, `${JSON.stringify(snapshot(), null, 2)}\n`);
}

const baseline: Entry[] = JSON.parse(readFileSync(FIXTURE, "utf8"));

describe("registry compared with the pre-redesign baseline", () => {
  const current = snapshot();
  const bySlug = new Map(current.map((entry) => [entry.slug, entry]));

  it("still has every baseline module", () => {
    const missing = baseline.filter((entry) => !bySlug.has(entry.slug)).map((entry) => entry.slug);
    expect(missing).toEqual([]);
  });

  it.each(baseline.map((entry) => [entry.slug, entry] as const))(
    "%s keeps its IDs, activities and answer key",
    (slug, entry) => {
      expect(bySlug.get(slug)).toEqual(entry);
    }
  );

  it("keeps the baseline modules in their trail order", () => {
    const order = current.map((entry) => entry.slug).filter((slug) => baseline.some((entry) => entry.slug === slug));
    expect(order).toEqual(baseline.map((entry) => entry.slug));
  });
});

describe("completion rules are unchanged", () => {
  const attempt = (passed: boolean) => ({ score: passed ? 100 : 0, passed, completedAt: "2026-12-01T00:00:00.000Z" });
  const all = { hasSimulation: true, hasQuiz: true, hasChallenge: true };

  it("counts lesson, simulation, passed quiz and passed challenge as milestones", () => {
    expect(getLessonCompletion(undefined, all)).toMatchObject({ completed: 0, total: 4, percentage: 0 });
    expect(
      getLessonCompletion(
        {
          lessonCompletedAt: "2026-12-01T00:00:00.000Z",
          simulationCompletedAt: "2026-12-01T00:00:00.000Z",
          quizAttempts: [attempt(false), attempt(true)],
          challengeAttempts: [{ ...attempt(false), verdict: "failed" }],
        },
        all
      )
    ).toMatchObject({ completed: 3, total: 4, percentage: 75 });
  });

  it("only counts activities the module has, and labs never count", () => {
    for (const module of learningPath) {
      const activities = getModuleActivities(module);
      const expected = 1 + Number(activities.hasSimulation) + Number(activities.hasQuiz) + Number(activities.hasChallenge);
      expect(getLessonCompletion(undefined, activities).total).toBe(expected);
    }
  });
});
