import { BOUNTY_RANKS, type BountyRank } from "../schemas/bounty";

/**
 * Rank progression (ADR 0003 §2). A learner starts as a Greenhorn; three
 * claimed bounties *at the current rank* promote them. Rank depends only on
 * claim counts, never on points, and never decreases because claims only
 * accumulate (compaction keeps the per-rank totals).
 */

export const CLAIMS_TO_RANK_UP = 3;

export type ClaimsByRank = Record<BountyRank, number>;

export const NO_CLAIMS: ClaimsByRank = { greenhorn: 0, deputy: 0, marshal: 0 };

export type RankProgress = {
  rank: BountyRank;
  /** The next rank, or null at the top. */
  next: BountyRank | null;
  /** Claims at the current rank that count toward the next one. */
  claimsAtRank: number;
  claimsNeeded: number;
};

export function getRankProgress(claims: ClaimsByRank): RankProgress {
  let index = 0;
  while (index < BOUNTY_RANKS.length - 1 && claims[BOUNTY_RANKS[index]] >= CLAIMS_TO_RANK_UP) {
    index++;
  }
  const rank = BOUNTY_RANKS[index];
  const next = index < BOUNTY_RANKS.length - 1 ? BOUNTY_RANKS[index + 1] : null;
  return {
    rank,
    next,
    claimsAtRank: next === null ? claims[rank] : Math.min(claims[rank], CLAIMS_TO_RANK_UP),
    claimsNeeded: next === null ? 0 : CLAIMS_TO_RANK_UP,
  };
}

/** Ranks below the given one, nearest first. */
export function lowerRanks(rank: BountyRank): BountyRank[] {
  return BOUNTY_RANKS.slice(0, BOUNTY_RANKS.indexOf(rank)).reverse();
}
