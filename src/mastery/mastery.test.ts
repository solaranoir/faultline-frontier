/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { conceptMap } from "../content/concept-map";
import { labsByLesson } from "../content/labs";
import { learningPath } from "../content/registry";
import { randomStream } from "../engine/random";
import type { Progress } from "../progress/progress-schema";
import { collectEvidence, itemKey, type ItemEvidence, type ItemKind } from "./evidence";
import { deriveMastery, stateRank, type ConceptMastery } from "./mastery";
import { deriveMistakes, isOpen } from "./mistakes";

const NOW = new Date("2027-06-01T00:00:00Z");
const at = (minute: number) => new Date(Date.UTC(2027, 0, 1, 0, minute)).toISOString();
const ev = (slug: string, kind: ItemKind, itemId: string, correct: boolean, minute: number, attemptId?: string): ItemEvidence => ({
  key: itemKey(slug, kind, itemId),
  slug,
  kind,
  itemId,
  correct,
  at: at(minute),
  ...(attemptId ? { attemptId } : {}),
});

// C-DC-03 contention and race analysis: a quiz question and a challenge test in stale-marshal.
const quiz = (correct: boolean, minute: number) => ev("stale-marshal", "quiz", "fencing", correct, minute);
const test = (correct: boolean, minute: number) => ev("stale-marshal", "test", "fenced_store_reject_stale", correct, minute);
const stateOf = (result: ConceptMastery[], id: string) => result.find((c) => c.conceptId === id)!;

describe("collectEvidence", () => {
  it("turns detailed attempts into item results and ignores outcome-only ones", () => {
    const progress: Progress = {
      version: 1,
      lessons: {
        "stale-marshal": {
          quizAttempts: [
            { score: 50, passed: false, completedAt: at(1) },
            { id: "q2", score: 50, passed: false, completedAt: at(2), answers: { fencing: { chosen: ["b"], correct: false } } },
          ],
          challengeAttempts: [
            { score: 0, passed: false, verdict: "rejected", completedAt: at(3) },
            {
              id: "c2",
              score: 50,
              passed: false,
              verdict: "rejected",
              completedAt: at(4),
              tests: { fenced_store_reject_stale: "passed", fenced_store_concurrent_writes: "error", fenced_store_missing_key: "skipped" },
            },
          ],
        },
        "last-item": {
          quizAttempts: [],
          challengeAttempts: [],
          labRuns: [
            { id: "l1", labId: "last-item", model: { id: "m", version: 1 }, seed: 1, controls: {}, status: "completed", goals: { "no-overselling": "met", "all-sold": "no-data" }, traceHash: "0123abcd", completedAt: at(5) },
            { id: "l2", labId: "last-item", model: { id: "m", version: 1 }, seed: 1, controls: {}, status: "budget-exhausted", goals: { "no-overselling": "not-met" }, traceHash: "0123abcd", completedAt: at(6) },
          ],
        },
      },
    };
    expect(collectEvidence(progress)).toEqual([
      ev("stale-marshal", "quiz", "fencing", false, 2, "q2"),
      ev("stale-marshal", "test", "fenced_store_concurrent_writes", false, 4, "c2"),
      ev("stale-marshal", "test", "fenced_store_reject_stale", true, 4, "c2"),
      ev("last-item", "goal", "no-overselling", true, 5, "l1"),
    ]);
  });
});

describe("deriveMistakes", () => {
  it("opens a mistake on a miss, counts repeats, and resolves it on the next correct result", () => {
    const [mistake] = deriveMistakes([quiz(false, 1), quiz(false, 2), quiz(true, 3)]);
    expect(mistake).toMatchObject({ itemId: "fencing", missedAt: at(1), lastMissedAt: at(2), misses: 2, resolvedAt: at(3) });
  });

  it("keeps resolved mistakes as history and opens a new one on a later miss", () => {
    const mistakes = deriveMistakes([quiz(false, 1), quiz(true, 2), quiz(false, 3)]);
    expect(mistakes.map((m) => [m.missedAt, m.resolvedAt])).toEqual([
      [at(1), at(2)],
      [at(3), undefined],
    ]);
    expect(mistakes.filter(isOpen)).toHaveLength(1);
  });

  it("a correct result on a different item does not resolve it", () => {
    expect(deriveMistakes([quiz(false, 1), test(true, 2)]).filter(isOpen)).toHaveLength(1);
  });
});

describe("deriveMastery", () => {
  it("is not started with no evidence", () => {
    expect(deriveMastery([], conceptMap, NOW).every((c) => c.state === "not-started")).toBe(true);
  });

  it("is practising with only a quiz answer, or only practical work", () => {
    expect(stateOf(deriveMastery([quiz(true, 1)], conceptMap, NOW), "C-DC-03").state).toBe("practising");
    expect(stateOf(deriveMastery([test(true, 1)], conceptMap, NOW), "C-DC-03").state).toBe("practising");
  });

  it("is demonstrated by a correct quiz answer and practical work, and says which", () => {
    const result = stateOf(deriveMastery([quiz(true, 1), test(true, 2)], conceptMap, NOW), "C-DC-03");
    expect(result.state).toBe("demonstrated");
    expect(result.because).toEqual({ quiz: quiz(true, 1), practical: test(true, 2), demonstratedAt: at(2) });
  });

  it("needs review after a miss following a demonstration, until demonstrated again", () => {
    const missed = stateOf(deriveMastery([quiz(true, 1), test(true, 2), test(false, 3)], conceptMap, NOW), "C-DC-03");
    expect(missed.state).toBe("needs-review");
    expect(missed.because).toEqual({ miss: test(false, 3), demonstratedAt: at(2) });
    const again = [quiz(true, 1), test(true, 2), test(false, 3), test(true, 4), quiz(true, 5)];
    expect(stateOf(deriveMastery(again, conceptMap, NOW), "C-DC-03").state).toBe("demonstrated");
  });

  it("only counts evidence since the latest miss", () => {
    expect(stateOf(deriveMastery([quiz(true, 1), test(false, 2), test(true, 3)], conceptMap, NOW), "C-DC-03").state).toBe("practising");
  });

  it("ignores evidence stamped after now", () => {
    const future = new Date(Date.UTC(2026, 0, 1));
    expect(stateOf(deriveMastery([quiz(true, 1), test(true, 2)], conceptMap, future), "C-DC-03").state).toBe("not-started");
  });

  it("ignores items the concept map doesn't know", () => {
    expect(deriveMastery([ev("nowhere", "quiz", "x", true, 1)], conceptMap, NOW).every((c) => c.state === "not-started")).toBe(true);
  });
});

/** Every item in the real content, for simulated learners. */
const ITEMS: Array<[string, ItemKind, string]> = learningPath.flatMap((module) => {
  const slug = module.lesson.slug;
  return [
    ...(module.quiz?.questions ?? []).map((q): [string, ItemKind, string] => [slug, "quiz", q.id]),
    ...(module.challenge?.tests ?? []).map((t): [string, ItemKind, string] => [slug, "test", t.testId]),
    ...(labsByLesson[slug]?.goals ?? []).map((g): [string, ItemKind, string] => [slug, "goal", g.id]),
  ];
});

function simulatedLearner(seed: number, events: number): ItemEvidence[] {
  const random = randomStream(seed, "mastery-learner");
  return Array.from({ length: events }, (_, index) => {
    const [slug, kind, itemId] = ITEMS[Math.floor(random() * ITEMS.length)];
    return ev(slug, kind, itemId, random() < 0.7, index, `a${index}`);
  });
}

describe("properties over simulated learners", () => {
  const seeds = Array.from({ length: 60 }, (_, i) => i + 1);

  it("the same evidence, in any order, always gives the same result", () => {
    for (const seed of seeds) {
      const evidence = simulatedLearner(seed, 300);
      const shuffled = [...evidence].reverse();
      expect(deriveMastery(shuffled, conceptMap, NOW)).toEqual(deriveMastery(evidence, conceptMap, NOW));
      expect(deriveMistakes(shuffled)).toEqual(deriveMistakes(evidence));
    }
  });

  it("adding a correct result, at any time, never lowers a state", () => {
    for (const seed of seeds) {
      const random = randomStream(seed, "insert");
      const evidence = simulatedLearner(seed, 200);
      const before = deriveMastery(evidence, conceptMap, NOW);
      const [slug, kind, itemId] = ITEMS[Math.floor(random() * ITEMS.length)];
      const minute = Math.floor(random() * 220) - 10;
      const after = deriveMastery([...evidence, ev(slug, kind, itemId, true, minute, "extra")], conceptMap, NOW);
      for (const [index, concept] of before.entries()) {
        expect(stateRank(after[index].state), `seed ${seed} ${concept.conceptId}`).toBeGreaterThanOrEqual(stateRank(concept.state));
      }
    }
  });

  it("simulated learners reach every state, so these properties are not vacuous", () => {
    const seen = new Set(seeds.flatMap((seed) => deriveMastery(simulatedLearner(seed, 300), conceptMap, NOW).map((c) => c.state)));
    expect([...seen].sort()).toEqual(["demonstrated", "needs-review", "not-started", "practising"]);
  });

  it("every state is explained by its evidence", () => {
    for (const seed of seeds) {
      for (const concept of deriveMastery(simulatedLearner(seed, 300), conceptMap, NOW)) {
        const { state, because, results } = concept;
        if (state === "not-started") expect(results).toBe(0);
        if (state === "demonstrated") {
          expect(because.quiz?.correct && because.practical?.correct).toBe(true);
          expect(because.quiz!.kind).toBe("quiz");
          expect(because.practical!.kind).not.toBe("quiz");
          if (because.miss) expect(because.miss.at <= because.quiz!.at && because.miss.at <= because.practical!.at).toBe(true);
        }
        if (state === "needs-review") expect(because.demonstratedAt && because.miss && because.miss.at >= because.demonstratedAt).toBeTruthy();
      }
    }
  });

  it("old saves without detail never produce mistakes or mastery", () => {
    const lessons: Progress["lessons"] = {};
    for (const module of learningPath) {
      lessons[module.lesson.slug] = {
        lessonCompletedAt: at(1),
        quizAttempts: [{ score: 20, passed: false, completedAt: at(2) }],
        challengeAttempts: [{ score: 0, passed: false, verdict: "rejected", completedAt: at(3) }],
      };
    }
    const evidence = collectEvidence({ version: 1, lessons });
    expect(evidence).toEqual([]);
    expect(deriveMistakes(evidence)).toEqual([]);
    expect(deriveMastery(evidence, conceptMap, NOW).every((c) => c.state === "not-started")).toBe(true);
  });
});

describe("boundaries", () => {
  const source = (file: string) =>
    readFileSync(join(process.cwd(), "src", "mastery", file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

  it("is pure: no clock, storage or Math.random", () => {
    for (const file of ["evidence.ts", "mistakes.ts", "mastery.ts"]) {
      expect(source(file), file).not.toMatch(/Date\.now|new Date\(\)|Math\.random|localStorage|sessionStorage|performance\.now/);
    }
  });

  it("never gates content: nothing that routes or locks imports it", () => {
    const importers: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !path.includes(`${join("src", "mastery")}`)) {
          if (/from "[./]*\/?mastery\//.test(readFileSync(path, "utf8"))) importers.push(path);
        }
      }
    };
    walk(join(process.cwd(), "src"));
    // Only the Marshal's Log dashboard may read mastery (#171). Routes, lesson
    // pages, the scheduler and progress never do, so nothing can be locked by it.
    for (const path of importers) expect(path).toMatch(/components[/\\]log[/\\]/);
  });
});

describe("budget", () => {
  it("derives mastery and mistakes for a heavy learner in under 5 ms (median)", () => {
    // About a worst-case year's detail: 10 detailed attempts at every quiz and challenge, full lab history.
    const evidence = simulatedLearner(7, 3_500);
    const runs: number[] = [];
    for (let i = 0; i < 25; i++) {
      const start = performance.now();
      deriveMastery(evidence, conceptMap, NOW);
      deriveMistakes(evidence);
      runs.push(performance.now() - start);
    }
    const median = runs.sort((a, b) => a - b)[Math.floor(runs.length / 2)];
    console.log(`MEASURE mastery and mistakes, 3,500 results: median ${median.toFixed(2)} ms (budget 5 ms)`);
    expect(median).toBeLessThan(5);
  });
});
