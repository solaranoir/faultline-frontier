import { describeBounty, getBounty } from "../../content/bounties";
import { getLearningModule, getLessonPath } from "../../content/registry";
import type { UnlockHint } from "../../bounties/unlock";
import { bountyIdOf, LATE_CLAIM_DAYS, type Assignment, type AssignmentStatus } from "../../bounties/ledger-schema";
import { dayNumber } from "../../bounties/scheduler";
import type { BountyKind, BountyRank } from "../../schemas/bounty";

/**
 * Board copy (ADR 0003 §6): recognition, not an economy. No streaks,
 * countdowns, spendable currency or guilt; points appear only in History.
 */

export const RANK_NAMES: Record<BountyRank, string> = {
  greenhorn: "Greenhorn",
  deputy: "Deputy",
  marshal: "Marshal",
};

export const RANK_MEANINGS: Record<BountyRank, string> = {
  greenhorn: "Quizzes on the core lessons and short coding warm-ups. Everyone starts here.",
  deputy: "Quizzes on the advanced lessons and the intermediate coding challenges.",
  marshal: "The advanced coding challenges and the fault-injection labs.",
};

export const KIND_NAMES: Record<BountyKind, string> = {
  quiz: "Quiz",
  challenge: "Coding challenge",
  lab: "Lab",
};

const ACTIONS: Record<BountyKind, string> = {
  quiz: "Take the quiz",
  challenge: "Open the challenge",
  lab: "Run the lab",
};

export const STATUS_NAMES: Record<AssignmentStatus, string> = {
  assigned: "Open",
  claimed: "Claimed",
  "claimed-late": "Claimed late",
  expired: "Expired",
};

export type ReasonCode = NonNullable<Assignment["reason"]>["code"];

export function reasonText(code: ReasonCode, rank: BountyRank): string {
  const name = RANK_NAMES[rank];
  switch (code) {
    case "fresh-at-rank":
      return `A ${name} bounty you haven't done yet.`;
    case "familiar-at-rank":
      return `You've done every new ${name} bounty open to you, so this one is a revisit.`;
    case "fresh-lower-rank":
      return `Nothing at ${name} is open to you right now, so this is new work from an earlier rank.`;
    case "familiar-lower-rank":
      return `Nothing at ${name} is open to you right now, so this is a revisit from an earlier rank.`;
    case "first-code":
      return "Your first coding bounty: your first three bounties always include one.";
  }
}

/**
 * How work at a rank opens (ADR 0003 §3): one rule at every rank, stated
 * with the lesson that gets the learner closest to it.
 */
export function unlockText(rank: BountyRank, hint: UnlockHint | null): string {
  const name = RANK_NAMES[rank];
  if (!hint) return `Every ${name} bounty open to you has been offered in the last two weeks; they come round again after that.`;
  const title = getLearningModule(hint.slug)?.lesson.title ?? hint.slug;
  const rule = `${name} bounties open as you finish the lessons they build on.`;
  if (hint.opens === 0) return `${rule} “${title}” is the next lesson toward one.`;
  return `${rule} Finishing “${title}” opens ${hint.opens === 1 ? "one more" : `${hint.opens} more`}.`;
}

export const isLowerRankReason = (code: ReasonCode) => code === "fresh-lower-rank" || code === "familiar-lower-rank";

/** What the board shows for a row, from the live catalog when possible, else the snapshot. */
export type RowView = {
  title: string;
  kind: BountyKind;
  rank: BountyRank;
  rewardTitle: string;
  points: number;
  path: string;
  action: string;
  lessonTitle: string;
  brief?: string;
  requires: { slug: string; title: string }[];
};

export function viewRow(row: Assignment): RowView {
  const bounty = getBounty(bountyIdOf(row));
  const live = bounty ? describeBounty(bounty) : undefined;
  const { snapshot } = row;
  return {
    title: snapshot.title,
    kind: snapshot.kind,
    rank: snapshot.rank,
    rewardTitle: snapshot.reward.title,
    points: snapshot.reward.points,
    path: live?.path ?? `${getLessonPath(snapshot.ref)}/${snapshot.kind}`,
    action: ACTIONS[snapshot.kind],
    lessonTitle: live?.lessonTitle ?? getLearningModule(snapshot.ref)?.lesson.title ?? snapshot.ref,
    brief: live?.brief,
    requires: (bounty?.requires ?? []).map((slug) => ({
      slug,
      title: getLearningModule(slug)?.lesson.title ?? slug,
    })),
  };
}

const dayFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "short",
  month: "short",
  day: "numeric",
});
const longFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "long",
  day: "numeric",
  year: "numeric",
});

const toDate = (day: number) => new Date(day * 86_400_000);

/** "Wed, Mar 10" for a YYYY-MM-DD calendar date (no time zone involved). */
export function formatDay(localDate: string): string {
  return dayFormat.format(toDate(dayNumber(localDate)));
}

/** The Monday that starts a date's week, as a day number. */
export function weekStart(localDate: string): number {
  const day = dayNumber(localDate);
  // Day 0 (1970-01-01) was a Thursday.
  return day - ((day + 3) % 7);
}

export function formatWeek(start: number): string {
  return `Week of ${longFormat.format(toDate(start))}`;
}

/** The last date an expired row can still be claimed, or null if that has passed. */
export function lateClaimUntil(row: Assignment, today: string): string | null {
  if (row.status !== "expired") return null;
  const last = dayNumber(row.localDate) + LATE_CLAIM_DAYS;
  if (dayNumber(today) > last) return null;
  return longFormat.format(toDate(last));
}
