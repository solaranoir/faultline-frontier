import { describe, expect, it } from "vitest";

import { conceptMap } from "../content/concept-map";
import { learningPath } from "../content/registry";
import { randomStream } from "../engine/random";
import { EMPTY_PROGRESS, type Progress } from "../progress/progress-schema";
import { practiceCatalog } from "./catalog";
import { itemKey, type ItemEvidence, type ItemKind } from "./evidence";
import { deriveMastery } from "./mastery";
import { deriveMistakes } from "./mistakes";
import { activityConcepts, MAX_PRACTICE, PRACTICE_REASONS, recommendPractice, type Practice } from "./practice";

const NOW = new Date("2027-06-01T00:00:00Z");
const at = (minute: number) => new Date(Date.UTC(2027, 0, 1, 0, minute)).toISOString();
const ev = (slug: string, kind: ItemKind, itemId: string, correct: boolean, minute: number): ItemEvidence => ({
  key: itemKey(slug, kind, itemId), slug, kind, itemId, correct, at: at(minute),
});
const noProgress = (): Progress => ({ ...EMPTY_PROGRESS, lessons: {} });
const allFinished = (): Progress => ({
  ...EMPTY_PROGRESS,
  lessons: Object.fromEntries(learningPath.map((m) => [m.lesson.slug, { quizAttempts: [], challengeAttempts: [], lessonCompletedAt: at(0) }])),
});

function recommend(evidence: ItemEvidence[], progress: Progress = noProgress()): Practice[] {
  return recommendPractice({
    mastery: deriveMastery(evidence, conceptMap, NOW),
    mistakes: deriveMistakes(evidence),
    progress,
    catalog: practiceCatalog,
    conceptMap,
  });
}

const first = learningPath[0].lesson.slug;

describe("recommendPractice", () => {
  it("starts a new learner on the first lesson of the trail", () => {
    expect(recommend([])).toEqual([
      { activity: { slug: first, kind: "lesson", path: `/lessons/${first}` }, reason: { code: "start-exploration" } },
    ]);
  });

  it("resumes a started lesson rather than starting a new one", () => {
    const progress = noProgress();
    progress.lessons[first] = { quizAttempts: [], challengeAttempts: [], simulationCompletedAt: at(1) };
    expect(recommend([], progress)[0].reason).toEqual({ code: "resume-mission" });
  });

  it("puts an open mistake first, pointing at the activity it was missed in", () => {
    const [top] = recommend([ev("stale-marshal", "test", "fenced_store_reject_stale", false, 3)]);
    expect(top).toEqual({
      activity: { slug: "stale-marshal", kind: "challenge", path: "/lessons/stale-marshal/challenge" },
      reason: { code: "revisit-mistake", mistake: { kind: "test", itemId: "fenced_store_reject_stale", missedAt: at(3), misses: 1 } },
    });
  });

  it("drops a mistake once it's put right", () => {
    const list = recommend([
      ev("stale-marshal", "quiz", "fencing", false, 1),
      ev("stale-marshal", "quiz", "fencing", true, 2),
    ]);
    expect(list.some((p) => p.reason.code === "revisit-mistake")).toBe(false);
  });

  it("asks for practical work on a concept only answered in quizzes", () => {
    // C-DC-03 via a stale-marshal quiz question; its first practical home on the trail is a challenge or lab.
    const list = recommend([ev("stale-marshal", "quiz", "fencing", true, 1)], allFinished());
    const apply = list.find((p) => p.reason.code === "apply-concept" && p.reason.conceptId === "C-DC-03")!;
    expect(["challenge", "lab"]).toContain(apply.activity.kind);
    expect(activityConcepts(conceptMap, apply.activity.slug, apply.activity.kind)).toContain("C-DC-03");
  });

  it("sends a concept that needs review back to where it was missed", () => {
    const list = recommend([
      ev("stale-marshal", "quiz", "fencing", true, 1),
      ev("stale-marshal", "test", "fenced_store_reject_stale", true, 2),
      ev("last-item", "quiz", "lock", false, 3),
    ], allFinished());
    expect(list).toContainEqual({
      activity: { slug: "last-item", kind: "quiz", path: "/lessons/last-item/quiz" },
      reason: { code: "revisit-mistake", mistake: { kind: "quiz", itemId: "lock", missedAt: at(3), misses: 1 } },
    });
    // The same activity appears once, under its most important reason.
    expect(list.filter((p) => p.activity.path === "/lessons/last-item/quiz")).toHaveLength(1);
  });

  it("has nothing to recommend for a learner who has finished everything and mastered what they tried", () => {
    const list = recommend([
      ev("stale-marshal", "quiz", "fencing", true, 1),
      ev("stale-marshal", "test", "fenced_store_reject_stale", true, 2),
    ], allFinished());
    expect(list).toEqual([]);
  });
});

function simulated(seed: number): { evidence: ItemEvidence[]; progress: Progress } {
  const random = randomStream(seed, "practice-learner");
  const items = learningPath.flatMap((m) => [
    ...(m.quiz?.questions ?? []).map((q) => [m.lesson.slug, "quiz", q.id] as const),
    ...(m.challenge?.tests ?? []).map((t) => [m.lesson.slug, "test", t.testId] as const),
  ]);
  const evidence = Array.from({ length: 150 }, (_, i) => {
    const [slug, kind, id] = items[Math.floor(random() * items.length)];
    return ev(slug, kind, id, random() < 0.75, i);
  });
  const progress = noProgress();
  for (const module of learningPath.slice(0, Math.floor(random() * learningPath.length))) {
    progress.lessons[module.lesson.slug] = { quizAttempts: [], challengeAttempts: [], lessonCompletedAt: at(0) };
  }
  return { evidence, progress };
}

describe("properties", () => {
  const seeds = Array.from({ length: 40 }, (_, i) => i + 1);

  it("is deterministic and independent of input order, with a stable order", () => {
    for (const seed of seeds) {
      const { evidence, progress } = simulated(seed);
      const list = recommend(evidence, progress);
      expect(recommend([...evidence].reverse(), progress)).toEqual(list);
      expect(list.length).toBeLessThanOrEqual(MAX_PRACTICE);
      const priorities = list.map((p) => PRACTICE_REASONS.indexOf(p.reason.code));
      expect(priorities).toEqual([...priorities].sort((a, b) => a - b));
    }
  });

  it("every recommendation is an existing activity, once, with a complete reason", () => {
    for (const seed of seeds) {
      const { evidence, progress } = simulated(seed);
      const list = recommend(evidence, progress);
      expect(new Set(list.map((p) => p.activity.path)).size).toBe(list.length);
      for (const { activity, reason } of list) {
        const module = practiceCatalog.find((m) => m.slug === activity.slug)!;
        expect(module, activity.slug).toBeDefined();
        const exists = { lesson: true, quiz: module.hasQuiz, challenge: module.hasChallenge, lab: module.hasLab, expedition: false }[activity.kind];
        expect(exists, activity.path).toBe(true);
        if (reason.code === "revisit-mistake") expect(reason.mistake.itemId).toBeTruthy();
        if (reason.code === "review-foundation" || reason.code === "apply-concept") {
          expect(activityConcepts(conceptMap, activity.slug, activity.kind)).toContain(reason.conceptId);
        }
      }
    }
  });

  it("never sends a learner back to a demonstrated concept unless a mistake reopened it", () => {
    for (const seed of seeds) {
      const { evidence, progress } = simulated(seed);
      const mastery = deriveMastery(evidence, conceptMap, NOW);
      const demonstrated = new Set(mastery.filter((c) => c.state === "demonstrated").map((c) => c.conceptId));
      for (const { reason } of recommend(evidence, progress)) {
        if (reason.code === "review-foundation" || reason.code === "apply-concept") {
          expect(demonstrated.has(reason.conceptId)).toBe(false);
        }
      }
    }
  });
});
