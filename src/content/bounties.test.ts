import { describe, expect, it } from "vitest";

import { BOUNTY_RANKS, BountySchema, REWARD_POINTS } from "../schemas/bounty";
import {
  BOUNTY_CATALOG_VERSION,
  bounties,
  bountyInputs,
  describeBounty,
  getBounty,
} from "./bounties";
import { labsByLesson } from "./labs";
import { learningModules, learningPath } from "./registry";

/**
 * One fingerprint per catalog version, over everything the scheduler reads.
 * If this test fails after a catalog edit, bump BOUNTY_CATALOG_VERSION and
 * add the new fingerprint here; never change an existing entry.
 */
const CATALOG_FINGERPRINTS: Record<number, string> = {
  1: "edb506d6",
  2: "ce47de95",
  3: "260cca61",
  4: "06f0730b",
  5: "4d9d53f7",
  6: "07faaf42",
  7: "0dea2633",
  8: "edbc14ad",
  9: "c52e6d04",
  10: "67596127",
  11: "dd758c0a",
  12: "1db22c26",
  13: "e3b7199f",
  14: "d59b1863",
  15: "0393c1df",
  16: "50294b8d",
};

function fingerprint(): string {
  const rows = [...bounties]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((b) => [
      b.id,
      b.kind,
      b.ref,
      b.rank,
      [...b.requires].sort(),
      b.active,
    ]);
  let hash = 0x811c9dc5;
  for (const char of JSON.stringify(rows)) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

describe("bounty catalog", () => {
  it("every entry is valid", () => {
    for (const input of bountyInputs) {
      const result = BountySchema.safeParse(input);
      expect(result.success, `${input.id}: ${result.error?.message}`).toBe(
        true,
      );
    }
  });

  it("has exactly one bounty per graded challenge, lab and quiz", () => {
    const expected: string[] = [];
    for (const module of learningPath) {
      const slug = module.lesson.slug;
      if (module.quiz) expected.push(`bounty.quiz.${slug}`);
      if (module.challenge) expected.push(`bounty.challenge.${slug}`);
      if (labsByLesson[slug]) expected.push(`bounty.lab.${slug}`);
    }
    expect(bounties.map((b) => b.id).sort()).toEqual(expected.sort());
    expect(new Set(bounties.map((b) => b.id)).size).toBe(bounties.length);
  });

  it("every bounty resolves to its activity and can be described", () => {
    for (const bounty of bounties) {
      const view = describeBounty(bounty);
      expect(view, bounty.id).toBeDefined();
      expect(view!.path).toBe(`/lessons/${bounty.ref}/${bounty.kind}`);
      expect(view!.reward.points).toBe(REWARD_POINTS[bounty.rank]);
      expect(getBounty(bounty.id)).toBe(bounty);
    }
  });

  it("requires only names existing lessons; quizzes and warm-ups never require their own lesson", () => {
    for (const bounty of bounties) {
      for (const slug of bounty.requires) {
        expect(
          learningModules[slug],
          `${bounty.id} requires ${slug}`,
        ).toBeDefined();
      }
      const warmup =
        bounty.kind === "challenge" &&
        learningModules[bounty.ref].challenge?.difficulty === "beginner";
      if (bounty.kind === "quiz" || warmup)
        expect(bounty.requires).not.toContain(bounty.ref);
      else expect(bounty.requires).toContain(bounty.ref);
    }
  });

  it("every beginner challenge is a Greenhorn warm-up open to newcomers (#136)", () => {
    const beginner = learningPath.filter(
      (module) => module.challenge?.difficulty === "beginner",
    );
    expect(beginner.map((module) => module.challenge!.id).sort()).toEqual([
      "challenge-warmup-dedupe",
    ]);
    for (const module of beginner) {
      const bounty = getBounty(`bounty.challenge.${module.lesson.slug}`);
      expect(bounty, module.lesson.slug).toMatchObject({
        rank: "greenhorn",
        requires: [],
        active: true,
      });
    }
    const otherCode = bounties.filter(
      (b) =>
        b.kind === "challenge" &&
        learningModules[b.ref].challenge?.difficulty !== "beginner",
    );
    for (const bounty of otherCode)
      expect(bounty.rank, bounty.id).not.toBe("greenhorn");
  });

  it("the prerequisite graph has no cycles", () => {
    const edges = new Map<string, string[]>();
    for (const bounty of bounties) {
      const next = bounty.requires.filter((slug) => slug !== bounty.ref);
      edges.set(bounty.ref, [...(edges.get(bounty.ref) ?? []), ...next]);
    }
    const state = new Map<string, "visiting" | "done">();
    const visit = (slug: string, trail: string[]): void => {
      if (state.get(slug) === "done") return;
      if (state.get(slug) === "visiting")
        throw new Error(`cycle: ${[...trail, slug].join(" → ")}`);
      state.set(slug, "visiting");
      for (const next of edges.get(slug) ?? []) visit(next, [...trail, slug]);
      state.set(slug, "done");
    };
    for (const slug of edges.keys()) visit(slug, []);
  });

  it("every rank has a pool, and a brand-new learner has Greenhorn work", () => {
    for (const rank of BOUNTY_RANKS) {
      expect(
        bounties.filter((b) => b.rank === rank && b.active).length,
        rank,
      ).toBeGreaterThanOrEqual(7);
    }
    const openToNewcomers = bounties.filter(
      (b) => b.rank === "greenhorn" && b.active && b.requires.length === 0,
    );
    expect(openToNewcomers.length).toBeGreaterThanOrEqual(7);
  });

  it("keeps requirements shallow: at most four lessons per bounty", () => {
    for (const bounty of bounties)
      expect(bounty.requires.length, bounty.id).toBeLessThanOrEqual(4);
  });

  it("reward titles are unique", () => {
    const titles = bounties.map((b) => b.reward.title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("the catalog version is bumped whenever the catalog changes", () => {
    expect(fingerprint()).toBe(CATALOG_FINGERPRINTS[BOUNTY_CATALOG_VERSION]);
  });
});
