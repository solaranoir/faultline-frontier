import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { conceptMap } from "./concept-map";
import { concepts, conceptsById, type ConceptId } from "./concepts";
import { labsByLesson } from "./labs";
import { learningPath } from "./registry";

/** ADR 0004 §5 (#166): every assessed item maps to concepts, and every concept is assessed. */

type Kind = "quiz" | "test" | "goal";
type Item = { slug: string; kind: Kind; id: string; concepts: readonly ConceptId[] };

function items(): Item[] {
  const all: Item[] = [];
  for (const [slug, map] of Object.entries(conceptMap)) {
    for (const [id, ids] of Object.entries(map.quiz)) all.push({ slug, kind: "quiz", id, concepts: ids });
    for (const [id, ids] of Object.entries(map.tests)) all.push({ slug, kind: "test", id, concepts: ids });
    for (const [id, ids] of Object.entries(map.goals)) all.push({ slug, kind: "goal", id, concepts: ids });
  }
  return all;
}

/**
 * Concepts no challenge test or lab goal exercises yet. Each needs new
 * practical content (#188); remove a concept from here as soon as it has some.
 */
const AWAITING_PRACTICAL: readonly ConceptId[] = ["C-FG-02", "C-LO-02"];

describe("concept set", () => {
  it("matches the 7.6 competency inventory: IDs, titles and territories", () => {
    const csv = readFileSync("docs/design/phase6/docs/competency-inventory.csv", "utf8");
    const rows = csv.trim().split("\n").slice(1).map((line) => line.split(",").slice(0, 3));
    expect(concepts.map((c) => [c.id, c.title, c.territory])).toEqual(rows);
  });
});

describe("concept map", () => {
  it("covers every module, and nothing else", () => {
    expect(Object.keys(conceptMap).sort()).toEqual(learningPath.map((m) => m.lesson.slug).sort());
  });

  it("maps every quiz question, challenge test and lab goal, and nothing that doesn't exist", () => {
    for (const module of learningPath) {
      const slug = module.lesson.slug;
      const map = conceptMap[slug];
      expect(Object.keys(map.quiz).sort(), `${slug} quiz`).toEqual((module.quiz?.questions ?? []).map((q) => q.id).sort());
      expect(Object.keys(map.tests).sort(), `${slug} tests`).toEqual((module.challenge?.tests ?? []).map((t) => t.testId).sort());
      expect(Object.keys(map.goals).sort(), `${slug} goals`).toEqual((labsByLesson[slug]?.goals ?? []).map((g) => g.id).sort());
    }
  });

  it("gives every lesson and item at least one known concept, without repeats", () => {
    for (const [slug, map] of Object.entries(conceptMap)) {
      expect(map.lesson.length, `${slug} lesson`).toBeGreaterThan(0);
    }
    const lists = [...Object.values(conceptMap).map((m) => m.lesson), ...items().map((item) => item.concepts)];
    for (const ids of lists) {
      expect(ids.length).toBeGreaterThan(0);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(conceptsById.has(id), id).toBe(true);
    }
  });

  it("assesses every concept with at least two items", () => {
    for (const { id } of concepts) {
      const count = items().filter((item) => item.concepts.includes(id)).length;
      expect(count, id).toBeGreaterThanOrEqual(2);
    }
  });

  it("assesses every concept with practical work, apart from the listed gaps", () => {
    const practical = new Set(items().filter((i) => i.kind !== "quiz").flatMap((i) => i.concepts));
    const missing = concepts.map((c) => c.id).filter((id) => !practical.has(id));
    expect(missing.sort()).toEqual([...AWAITING_PRACTICAL].sort());
  });
});
