import { randomStream, RANDOM_ALGORITHM } from "../engine/random";
import { hasEvidence } from "../progress/evidence";
import type { Progress } from "../progress/progress-schema";
import type { Bounty, BountyRank } from "../schemas/bounty";
import { getRankProgress, lowerRanks, type ClaimsByRank } from "./rank";

/**
 * Daily bounty selection (ADR 0003 §4). Pure: no clock, storage or
 * Math.random. The same inputs always give the same pick; the ledger (4.6)
 * persists the pick so an assigned day never changes.
 */

export const SELECTION_ALGORITHM = RANDOM_ALGORITHM;
export const NO_REPEAT_DAYS = 14;

/**
 * First-code guarantee (ADR 0003 §4a, #136): a learner's first
 * FIRST_CODE_BY_ASSIGNMENT bounties include at least one coding challenge.
 * If the earlier ones had none, this one is drawn from challenges only,
 * using the usual tiers, whenever any challenge is eligible.
 */
export const FIRST_CODE_BY_ASSIGNMENT = 3;

/** The part of an assignment the scheduler reads. */
export type AssignmentSummary = {
  localDate: string;
  bountyId: string;
  status: "assigned" | "claimed" | "claimed-late" | "expired";
};

export type SelectionInput = {
  learnerSeed: number;
  /** The learner's local calendar date, YYYY-MM-DD. */
  localDate: string;
  bounties: readonly Bounty[];
  catalogVersion: number;
  history: readonly AssignmentSummary[];
  claimsByRank: ClaimsByRank;
  progress: Progress;
};

export type Tier = "fresh-at-rank" | "familiar-at-rank" | "fresh-lower-rank" | "familiar-lower-rank";

/** "first-code": the pick came from the first-code guarantee, not the usual tiers. */
export type SelectionCode = Tier | "first-code";

export type Selection =
  | {
      bounty: Bounty;
      reason: {
        code: SelectionCode;
        rank: BountyRank;
        /** How many bounties were in the tier the pick came from. */
        tierSize: number;
        /** The lessons whose completion made this bounty assignable. */
        requiresMet: string[];
      };
    }
  | { bounty: null; reason: { code: "none-eligible"; rank: BountyRank } };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Whole days since 1970-01-01 for a YYYY-MM-DD date (calendar arithmetic only). */
export function dayNumber(localDate: string): number {
  if (!DATE.test(localDate)) throw new Error(`Invalid local date: ${localDate}`);
  const [year, month, day] = localDate.split("-").map(Number);
  const time = Date.UTC(year, month - 1, day);
  const check = new Date(time);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new Error(`Invalid local date: ${localDate}`);
  }
  return Math.round(time / 86_400_000);
}

export function selectBounty(input: SelectionInput): Selection {
  const { learnerSeed, localDate, bounties, catalogVersion, history, progress } = input;
  if (!Number.isInteger(learnerSeed) || learnerSeed < 0 || learnerSeed > 0xffffffff) {
    throw new Error("learnerSeed must be a uint32");
  }
  const today = dayNumber(localDate);
  const { rank } = getRankProgress(input.claimsByRank);

  const recentlyAssigned = new Set<string>();
  const claimed = new Set<string>();
  let earlier = 0;
  let earlierCode = false;
  for (const entry of history) {
    const age = today - dayNumber(entry.localDate);
    if (age > 0) {
      earlier++;
      if (entry.bountyId.startsWith("bounty.challenge.")) earlierCode = true;
    }
    if (age >= 0 && age <= NO_REPEAT_DAYS) recentlyAssigned.add(entry.bountyId);
    if (entry.status === "claimed" || entry.status === "claimed-late") claimed.add(entry.bountyId);
  }

  const eligible = bounties.filter(
    (bounty) =>
      bounty.active &&
      !recentlyAssigned.has(bounty.id) &&
      bounty.requires.every((slug) => Boolean(progress.lessons[slug]?.lessonCompletedAt))
  );
  const isFresh = (bounty: Bounty) =>
    !claimed.has(bounty.id) && !hasEvidence(progress, bounty.kind, bounty.ref);

  const atRank = eligible.filter((bounty) => bounty.rank === rank);
  const below = new Set(lowerRanks(rank));
  const lower = eligible.filter((bounty) => below.has(bounty.rank));

  const tiers: [Tier, Bounty[]][] = [
    ["fresh-at-rank", atRank.filter(isFresh)],
    ["familiar-at-rank", atRank.filter((bounty) => !isFresh(bounty))],
    ["fresh-lower-rank", lower.filter(isFresh)],
    ["familiar-lower-rank", lower.filter((bounty) => !isFresh(bounty))],
  ];

  const pick = (code: SelectionCode, tier: Bounty[]): Selection => {
    const sorted = [...tier].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const draw = randomStream(learnerSeed, `bounty|${localDate}|${catalogVersion}`)();
    const bounty = sorted[Math.min(sorted.length - 1, Math.floor(draw * sorted.length))];
    return {
      bounty,
      reason: { code, rank, tierSize: sorted.length, requiresMet: [...bounty.requires] },
    };
  };

  if (earlier === FIRST_CODE_BY_ASSIGNMENT - 1 && !earlierCode) {
    for (const [, tier] of tiers) {
      const code = tier.filter((bounty) => bounty.kind === "challenge");
      if (code.length > 0) return pick("first-code", code);
    }
  }

  for (const [code, tier] of tiers) {
    if (tier.length > 0) return pick(code, tier);
  }

  return { bounty: null, reason: { code: "none-eligible", rank } };
}
