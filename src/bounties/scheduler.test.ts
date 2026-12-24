/// <reference types="node" />
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { BOUNTY_CATALOG_VERSION, bounties } from "../content/bounties";
import { learningPath } from "../content/registry";
import { randomStream } from "../engine/random";
import { EMPTY_PROGRESS, type Progress } from "../progress/progress-schema";
import type { Bounty } from "../schemas/bounty";
import {
  CLAIMS_TO_RANK_UP,
  getRankProgress,
  NO_CLAIMS,
  type ClaimsByRank,
} from "./rank";
import {
  dayNumber,
  FIRST_CODE_BY_ASSIGNMENT,
  NO_REPEAT_DAYS,
  selectBounty,
  type AssignmentSummary,
  type Selection,
  type SelectionInput,
} from "./scheduler";

const START = Date.UTC(2027, 0, 1);
const dateOf = (offset: number) =>
  new Date(START + offset * 86_400_000).toISOString().slice(0, 10);

/** Record evidence for a bounty's activity, as the real app would. */
function complete(
  progress: Progress,
  bounty: Bounty,
  completedAt: string,
): Progress {
  const lesson = progress.lessons[bounty.ref] ?? {
    quizAttempts: [],
    challengeAttempts: [],
  };
  const next = { ...lesson };
  if (bounty.kind === "quiz")
    next.quizAttempts = [
      ...lesson.quizAttempts,
      { score: 100, passed: true, completedAt },
    ];
  if (bounty.kind === "challenge")
    next.challengeAttempts = [
      ...lesson.challengeAttempts,
      { score: 100, passed: true, verdict: "accepted", completedAt },
    ];
  if (bounty.kind === "lab")
    next.labRuns = [
      ...(lesson.labRuns ?? []),
      {
        labId: `${bounty.ref}-lab`,
        model: { id: bounty.ref, version: 1 },
        seed: 1,
        controls: {},
        status: "completed",
        goals: { goal: "met" },
        traceHash: "00000000",
        completedAt,
      },
    ];
  return { ...progress, lessons: { ...progress.lessons, [bounty.ref]: next } };
}

function completeLesson(
  progress: Progress,
  slug: string,
  at: string,
): Progress {
  const lesson = progress.lessons[slug] ?? {
    quizAttempts: [],
    challengeAttempts: [],
  };
  return {
    ...progress,
    lessons: {
      ...progress.lessons,
      [slug]: { ...lesson, lessonCompletedAt: at },
    },
  };
}

type Day = {
  localDate: string;
  selection: Selection;
  rank: string;
  input: SelectionInput;
};

/**
 * A simulated learner: finishes one lesson a day in path order and claims
 * the day's bounty with the given probability (deterministic per seed).
 */
function simulate(
  learnerSeed: number,
  days: number,
  claimRate = 0.8,
  studies = true,
): Day[] {
  const behaviour = randomStream(learnerSeed, "simulated-learner");
  let progress: Progress = { ...EMPTY_PROGRESS, lessons: {} };
  const history: AssignmentSummary[] = [];
  const claims: ClaimsByRank = { ...NO_CLAIMS };
  const out: Day[] = [];

  for (let offset = 0; offset < days; offset++) {
    const localDate = dateOf(offset);
    const input: SelectionInput = {
      learnerSeed,
      localDate,
      bounties,
      catalogVersion: BOUNTY_CATALOG_VERSION,
      history: [...history],
      claimsByRank: { ...claims },
      progress,
    };
    const selection = selectBounty(input);
    out.push({
      localDate,
      selection,
      rank: getRankProgress(claims).rank,
      input,
    });

    if (selection.bounty) {
      const claimed = behaviour() < claimRate;
      history.push({
        localDate,
        bountyId: selection.bounty.id,
        status: claimed ? "claimed" : "expired",
      });
      if (claimed) {
        progress = complete(
          progress,
          selection.bounty,
          `${localDate}T18:00:00.000Z`,
        );
        claims[selection.bounty.rank]++;
      }
    }
    if (studies) {
      const lesson = learningPath[offset % learningPath.length].lesson.slug;
      progress = completeLesson(progress, lesson, `${localDate}T20:00:00.000Z`);
    }
  }
  return out;
}

describe("daily bounty scheduler", () => {
  it("gives the same pick for the same inputs", () => {
    for (const seed of [1, 42, 0xffffffff]) {
      const first = simulate(seed, 60).map(
        (day) => day.selection.bounty?.id ?? null,
      );
      const second = simulate(seed, 60).map(
        (day) => day.selection.bounty?.id ?? null,
      );
      expect(second).toEqual(first);
    }
  });

  // About 18,000 selections: runs in 2–5 s, which can pass vitest's 5 s
  // default on a busy CI runner, so it gets its own limit.
  it(
    "over a year and 50 learners: no repeats inside the window, requirements met, rank never falls",
    { timeout: 30_000 },
    () => {
      const rankOrder = ["greenhorn", "deputy", "marshal"];
      for (let seed = 1; seed <= 50; seed++) {
        const days = simulate(seed * 7919, 365);
        const lastSeen = new Map<string, number>();
        let previousRank = 0;
        for (const { localDate, selection, rank, input } of days) {
          const today = dayNumber(localDate);
          expect(rankOrder.indexOf(rank)).toBeGreaterThanOrEqual(previousRank);
          previousRank = rankOrder.indexOf(rank);
          if (!selection.bounty) continue;

          const seen = lastSeen.get(selection.bounty.id);
          if (seen !== undefined)
            expect(
              today - seen,
              `${selection.bounty.id} on ${localDate}`,
            ).toBeGreaterThan(NO_REPEAT_DAYS);
          lastSeen.set(selection.bounty.id, today);

          for (const slug of selection.bounty.requires) {
            expect(
              input.progress.lessons[slug]?.lessonCompletedAt,
              `${selection.bounty.id} requires ${slug}`,
            ).toBeDefined();
          }
          // Never above the learner's rank.
          expect(rankOrder.indexOf(selection.bounty.rank)).toBeLessThanOrEqual(
            rankOrder.indexOf(rank),
          );
        }
      }
    },
  );

  it("a learner who keeps claiming reaches Marshal and is then offered Marshal work", () => {
    const days = simulate(7, 120, 1);
    expect(days.at(-1)!.rank).toBe("marshal");
    expect(
      days.some(
        (day) =>
          day.rank === "marshal" && day.selection.bounty?.rank === "marshal",
      ),
    ).toBe(true);
  });

  it("a brand-new learner gets a fresh Greenhorn bounty with no requirements", () => {
    const selection = simulate(99, 1)[0].selection;
    expect(selection.bounty?.rank).toBe("greenhorn");
    expect(selection.bounty?.requires).toEqual([]);
    expect(selection.reason.code).toBe("fresh-at-rank");
  });

  it("prefers fresh work, then repeats, then lower ranks, and explains an empty board", () => {
    const quizzes = bounties.filter(
      (b) => b.rank === "greenhorn" && b.requires.length === 0,
    );
    const deputy = bounties.find((b) => b.rank === "deputy")!;
    const base: SelectionInput = {
      learnerSeed: 5,
      localDate: "2027-03-01",
      bounties: [...quizzes.slice(0, 2), deputy],
      catalogVersion: 1,
      history: [],
      claimsByRank: { ...NO_CLAIMS },
      progress: { ...EMPTY_PROGRESS, lessons: {} },
    };
    expect(selectBounty(base).reason.code).toBe("fresh-at-rank");

    const doneBoth = quizzes
      .slice(0, 2)
      .reduce(
        (p, b) => complete(p, b, "2027-01-01T00:00:00.000Z"),
        base.progress,
      );
    expect(selectBounty({ ...base, progress: doneBoth }).reason.code).toBe(
      "familiar-at-rank",
    );

    const recent: AssignmentSummary[] = quizzes.slice(0, 2).map((b, i) => ({
      localDate: `2027-02-2${i}`,
      bountyId: b.id,
      status: "claimed",
    }));
    expect(selectBounty({ ...base, history: recent })).toEqual({
      bounty: null,
      reason: { code: "none-eligible", rank: "greenhorn" },
    });

    // A Deputy whose Deputy work is all locked falls back to Greenhorn work.
    const asDeputy = {
      ...base,
      claimsByRank: { ...NO_CLAIMS, greenhorn: CLAIMS_TO_RANK_UP },
    };
    const fallback = selectBounty(asDeputy);
    expect(fallback.reason).toMatchObject({
      code: "fresh-lower-rank",
      rank: "deputy",
    });
  });

  it("spreads picks evenly across a tier", () => {
    const tier = bounties.filter(
      (b) => b.rank === "greenhorn" && b.requires.length === 0,
    );
    const counts = new Map<string, number>();
    const learners = 4_000;
    for (let seed = 0; seed < learners; seed++) {
      const { bounty } = selectBounty({
        learnerSeed: seed,
        localDate: "2027-06-15",
        bounties: tier,
        catalogVersion: 1,
        history: [],
        claimsByRank: { ...NO_CLAIMS },
        progress: { ...EMPTY_PROGRESS, lessons: {} },
      });
      counts.set(bounty!.id, (counts.get(bounty!.id) ?? 0) + 1);
    }
    const fair = learners / tier.length;
    expect(counts.size).toBe(tier.length);
    for (const [id, count] of counts) {
      expect(count, id).toBeGreaterThan(fair * 0.75);
      expect(count, id).toBeLessThan(fair * 1.25);
    }
  });

  it("a catalog version bump changes picks only for the version it applies to", () => {
    const input = simulate(11, 1)[0].input;
    const picks = (catalogVersion: number) =>
      Array.from(
        { length: 30 },
        (_, day) =>
          selectBounty({ ...input, catalogVersion, localDate: dateOf(day) })
            .bounty!.id,
      );
    expect(picks(1)).toEqual(picks(1));
    expect(picks(2)).not.toEqual(picks(1));
  });

  it("a new learner's first three bounties include a coding bounty (#136)", () => {
    for (let seed = 0; seed < 2_000; seed++) {
      for (const [claimRate, studies] of [
        [0.8, true],
        [1, false],
        [0, false],
      ] as const) {
        const first = simulate(
          (seed * 2654435761) >>> 0,
          FIRST_CODE_BY_ASSIGNMENT,
          claimRate,
          studies,
        );
        const kinds = first.map((day) => day.selection.bounty?.kind);
        expect(
          kinds,
          `seed ${seed}, claimRate ${claimRate}, studies ${studies}`,
        ).toContain("challenge");
      }
    }
  });

  it("the first-code guarantee applies only to a third assignment after two without code", () => {
    const quizzes = bounties.filter(
      (b) =>
        b.kind === "quiz" && b.rank === "greenhorn" && b.requires.length === 0,
    );
    const warmups = bounties.filter(
      (b) =>
        b.kind === "challenge" &&
        b.rank === "greenhorn" &&
        b.requires.length === 0,
    );
    expect(warmups).toHaveLength(1); // the backoff (#287) and timeout (#325) warm-ups were retired
    const base: SelectionInput = {
      learnerSeed: 9,
      localDate: "2027-03-10",
      bounties,
      catalogVersion: BOUNTY_CATALOG_VERSION,
      history: [],
      claimsByRank: { ...NO_CLAIMS },
      progress: { ...EMPTY_PROGRESS, lessons: {} },
    };
    // Assignments, not calendar days: two quizzes a week apart still trigger it.
    const twoQuizzes: AssignmentSummary[] = [
      { localDate: "2027-03-01", bountyId: quizzes[0].id, status: "expired" },
      { localDate: "2027-03-08", bountyId: quizzes[1].id, status: "claimed" },
    ];
    const third = selectBounty({ ...base, history: twoQuizzes });
    expect(third.reason.code).toBe("first-code");
    expect(third.bounty?.kind).toBe("challenge");
    expect(third.reason).toMatchObject({ rank: "greenhorn", tierSize: 1 });

    // Not when an earlier bounty was code, not on the first two, not on the fourth.
    const hadCode: AssignmentSummary[] = [
      twoQuizzes[0],
      { ...twoQuizzes[1], bountyId: warmups[0].id },
    ];
    expect(selectBounty({ ...base, history: hadCode }).reason.code).not.toBe(
      "first-code",
    );
    expect(
      selectBounty({ ...base, history: twoQuizzes.slice(0, 1) }).reason.code,
    ).not.toBe("first-code");
    const threeQuizzes = [
      ...twoQuizzes,
      {
        localDate: "2027-03-09",
        bountyId: quizzes[2].id,
        status: "expired" as const,
      },
    ];
    expect(
      selectBounty({ ...base, history: threeQuizzes }).reason.code,
    ).not.toBe("first-code");

    // An entry for today itself is not an earlier assignment.
    const today: AssignmentSummary[] = [
      twoQuizzes[0],
      { ...twoQuizzes[1], localDate: base.localDate },
    ];
    expect(selectBounty({ ...base, history: today }).reason.code).not.toBe(
      "first-code",
    );

    // With no eligible challenge, the usual tiers apply.
    const quizOnly = selectBounty({
      ...base,
      bounties: quizzes,
      history: twoQuizzes,
    });
    expect(quizOnly.reason.code).toBe("fresh-at-rank");
  });

  it("rejects malformed inputs", () => {
    const input = simulate(3, 1)[0].input;
    expect(() => selectBounty({ ...input, localDate: "2027-02-30" })).toThrow();
    expect(() => selectBounty({ ...input, localDate: "27-1-1" })).toThrow();
    expect(() => selectBounty({ ...input, learnerSeed: -1 })).toThrow();
    expect(() => selectBounty({ ...input, learnerSeed: 1.5 })).toThrow();
  });

  it("matches the golden schedule for the first 30 days", () => {
    const schedule = simulate(20261205, 30).map(
      (day) => `${day.localDate} ${day.selection.bounty?.id ?? "-"}`,
    );
    if (process.env.PRINT_GOLDEN)
      console.log(JSON.stringify(schedule, null, 2));
    expect(schedule).toEqual(GOLDEN);
  });

  it("selects within budget with a full catalog and 1,000 history entries", () => {
    const input = simulate(17, 1)[0].input;
    const history: AssignmentSummary[] = Array.from(
      { length: 1_000 },
      (_, i) => ({
        localDate: dateOf(-1_000 + i),
        bountyId: bounties[i % bounties.length].id,
        status: i % 3 === 0 ? "expired" : "claimed",
      }),
    );
    const started = performance.now();
    for (let i = 0; i < 20; i++) selectBounty({ ...input, history });
    const perCall = (performance.now() - started) / 20;
    expect(perCall).toBeLessThan(25); // ADR budget is 5 ms; headroom for slow CI machines
  });

  it("is pure: no clock, storage or Math.random", () => {
    for (const file of ["scheduler.ts", "rank.ts"]) {
      const source = readFileSync(
        join(process.cwd(), "src", "bounties", file),
        "utf8",
      )
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      expect(source, file).not.toMatch(
        /Date\.now|new Date\(\)|Math\.random|localStorage|sessionStorage|performance\.now/,
      );
    }
  });
});

describe("rank progression", () => {
  it("promotes after three claims at the current rank and never past Marshal", () => {
    expect(getRankProgress(NO_CLAIMS)).toEqual({
      rank: "greenhorn",
      next: "deputy",
      claimsAtRank: 0,
      claimsNeeded: 3,
    });
    expect(getRankProgress({ greenhorn: 2, deputy: 0, marshal: 0 }).rank).toBe(
      "greenhorn",
    );
    expect(getRankProgress({ greenhorn: 3, deputy: 1, marshal: 0 })).toEqual({
      rank: "deputy",
      next: "marshal",
      claimsAtRank: 1,
      claimsNeeded: 3,
    });
    expect(getRankProgress({ greenhorn: 9, deputy: 3, marshal: 7 })).toEqual({
      rank: "marshal",
      next: null,
      claimsAtRank: 7,
      claimsNeeded: 0,
    });
    // Deputy claims don't count until the learner is a Deputy.
    expect(getRankProgress({ greenhorn: 1, deputy: 5, marshal: 0 }).rank).toBe(
      "greenhorn",
    );
  });
});

/**
 * Learner seed 20261205, simulated from 2027-01-01, catalog version 14 (the
 * first-code guarantee picks a challenge on day 3). If this changes, the
 * selection algorithm changed: that silently reshuffles every learner's
 * future days, so bump the algorithm or catalog version deliberately.
 */
const GOLDEN: string[] = [
  "2027-01-01 bounty.quiz.context-vars",
  "2027-01-02 bounty.quiz.yesterdays-weather",
  "2027-01-03 bounty.challenge.duplicate-writes",
  "2027-01-04 bounty.challenge.circuit-breaker-recovery",
  "2027-01-05 bounty.quiz.graceful-degradation",
  "2027-01-06 bounty.challenge.to-thread",
  "2027-01-07 bounty.challenge.context-vars",
  "2027-01-08 bounty.lab.taskgroup",
  "2027-01-09 bounty.lab.duplicate-writes",
  "2027-01-10 bounty.quiz.error-budgets",
  "2027-01-11 bounty.quiz.silent-relay",
  "2027-01-12 bounty.quiz.to-thread",
  "2027-01-13 bounty.quiz.missing-supply-crate",
  "2027-01-14 bounty.quiz.circuit-breaker-recovery",
  "2027-01-15 bounty.challenge.distributed-systems-failure-recovery-01",
  "2027-01-16 bounty.challenge.request-deadlines",
  "2027-01-17 bounty.quiz.cancellation-and-rollback",
  "2027-01-18 bounty.challenge.read-after-write-consistency",
  "2027-01-19 bounty.quiz.concurrency-limits",
  "2027-01-20 bounty.quiz.distributed-tracing",
  "2027-01-21 bounty.quiz.deadlines-and-concurrency",
  "2027-01-22 bounty.challenge.deadlines-and-concurrency",
  "2027-01-23 bounty.lab.taskgroup",
  "2027-01-24 bounty.lab.duplicate-writes",
  "2027-01-25 bounty.quiz.badge-without-bloodline",
  "2027-01-26 bounty.challenge.fault-injection",
  "2027-01-27 bounty.quiz.async-iterators",
  "2027-01-28 bounty.quiz.queue-tracing",
  "2027-01-29 bounty.challenge.dataclasses-and-value-objects",
  "2027-01-30 bounty.challenge.service-boundaries",
];
