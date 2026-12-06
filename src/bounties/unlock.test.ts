import { describe, expect, it } from "vitest";

import { bounties } from "../content/bounties";
import { learningPath } from "../content/registry";
import { EMPTY_PROGRESS, type Progress } from "../progress/progress-schema";
import type { Bounty } from "../schemas/bounty";
import { nextUnlock } from "./unlock";

const finished = (...slugs: string[]): Progress => ({
  ...EMPTY_PROGRESS,
  lessons: Object.fromEntries(
    slugs.map((slug) => [slug, { quizAttempts: [], challengeAttempts: [], lessonCompletedAt: "2027-01-01T00:00:00.000Z" }])
  ),
});

const bounty = (id: string, requires: string[], active = true): Bounty => ({
  id: `bounty.quiz.${id}`,
  kind: "quiz",
  ref: id,
  rank: "deputy",
  requires,
  reward: { title: id },
  active,
});

const [a, b, c] = learningPath.slice(0, 3).map((module) => module.lesson.slug);

describe("nextUnlock", () => {
  it("names the lesson that opens the most bounties on its own", () => {
    const catalog = [bounty("x", [a]), bounty("y", [b]), bounty("z", [b])];
    expect(nextUnlock("deputy", catalog, finished())).toEqual({ slug: b, opens: 2 });
  });

  it("breaks ties by trail order", () => {
    const catalog = [bounty("x", [c]), bounty("y", [a])];
    expect(nextUnlock("deputy", catalog, finished())).toEqual({ slug: a, opens: 1 });
  });

  it("prefers bounties needing the fewest lessons, and says when one lesson isn't enough", () => {
    expect(nextUnlock("deputy", [bounty("x", [a, b]), bounty("y", [c, b])], finished())).toEqual({ slug: b, opens: 0 });
    expect(nextUnlock("deputy", [bounty("x", [a, b]), bounty("y", [c])], finished())).toEqual({ slug: c, opens: 1 });
  });

  it("ignores finished lessons, other ranks and retired bounties", () => {
    const catalog = [bounty("x", [a, b]), { ...bounty("y", [c]), rank: "marshal" as const }, bounty("z", [c], false)];
    expect(nextUnlock("deputy", catalog, finished(a))).toEqual({ slug: b, opens: 1 });
  });

  it("returns null when nothing at the rank is waiting on a lesson", () => {
    expect(nextUnlock("deputy", [bounty("x", [a])], finished(a))).toBeNull();
    expect(nextUnlock("deputy", [], finished())).toBeNull();
  });

  it("always has a suggestion for a new Deputy or Marshal in the real catalog", () => {
    for (const rank of ["deputy", "marshal"] as const) {
      const hint = nextUnlock(rank, bounties, finished());
      expect(hint, rank).not.toBeNull();
      expect(learningPath.some((module) => module.lesson.slug === hint!.slug)).toBe(true);
    }
  });
});
