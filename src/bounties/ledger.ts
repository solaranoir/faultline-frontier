import { describeBounty } from "../content/bounties";
import { getEvidenceSince } from "../progress/evidence";
import type { Progress } from "../progress/progress-schema";
import { BOUNTY_RANKS, REWARD_POINTS, type Bounty, type BountyRank } from "../schemas/bounty";
import {
  LATE_CLAIM_DAYS,
  MAX_LEDGER_ASSIGNMENTS,
  type Assignment,
  type AssignmentSnapshot,
  type Ledger,
} from "./ledger-schema";
import { NO_CLAIMS, type ClaimsByRank } from "./rank";
import { dayNumber, selectBounty, type AssignmentSummary } from "./scheduler";

/**
 * The assignment ledger's rules (ADR 0003 §4, §5, §7, §8). Pure: the clock,
 * time zone, catalog and progress are passed in, and every function returns
 * a new ledger rather than writing anywhere. Storage lives in
 * `ledger-storage.ts`.
 */

/** What the ledger needs from the outside world at one moment. */
export type LedgerContext = {
  now: Date;
  /** IANA time zone, e.g. from Intl.DateTimeFormat().resolvedOptions(). */
  timeZone: string;
  bounties: readonly Bounty[];
  catalogVersion: number;
  progress: Progress;
};

export type Today =
  | { kind: "assigned"; localDate: string; assignment: Assignment; created: boolean }
  /** The device date is earlier than the latest assigned date: show the latest, create nothing. */
  | { kind: "clock-behind"; localDate: string; assignment: Assignment }
  | { kind: "none-eligible"; localDate: string; rank: BountyRank };

const dateFormats = new Map<string, Intl.DateTimeFormat>();

/** The calendar date (YYYY-MM-DD) of an instant in a time zone. */
export function localDateIn(instant: Date, timeZone: string): string {
  let format = dateFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    dateFormats.set(timeZone, format);
  }
  const parts = Object.fromEntries(format.formatToParts(instant).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

const byDate = (a: Assignment, b: Assignment) => (a.localDate < b.localDate ? -1 : a.localDate > b.localDate ? 1 : 0);

/** Claims per rank, from compacted totals plus current rows (late claims count). */
export function getClaimsByRank(ledger: Ledger): ClaimsByRank {
  const claims: ClaimsByRank = { ...NO_CLAIMS };
  for (const rank of BOUNTY_RANKS) claims[rank] = ledger.archived[rank].claimed + ledger.archived[rank].claimedLate;
  for (const row of ledger.assignments) {
    if (row.status === "claimed" || row.status === "claimed-late") claims[row.snapshot.rank]++;
  }
  return claims;
}

/** Points recorded for claimed work. Shown only in the history view (§6). */
export function getTotalPoints(ledger: Ledger): number {
  let points = 0;
  for (const rank of BOUNTY_RANKS) points += ledger.archived[rank].points;
  for (const row of ledger.assignments) {
    if (row.status === "claimed" || row.status === "claimed-late") points += row.snapshot.reward.points;
  }
  return points;
}

export function getHistory(ledger: Ledger): AssignmentSummary[] {
  return ledger.assignments.map(({ localDate, bountyId, status }) => ({ localDate, bountyId, status }));
}

function snapshotOf(bounty: Bounty): AssignmentSnapshot {
  return {
    title: describeBounty(bounty)?.title ?? bounty.reward.title,
    kind: bounty.kind,
    ref: bounty.ref,
    rank: bounty.rank,
    reward: { title: bounty.reward.title, points: REWARD_POINTS[bounty.rank] },
  };
}

/**
 * Move statuses forward from the evidence (§5). Idempotent: claimed rows and
 * final expired rows are never touched, so running it twice claims once.
 *
 *   assigned ─(evidence on the date)─▶ claimed
 *   assigned ─(date passes)─▶ expired ─(evidence within 7 days)─▶ claimed-late
 */
export function reconcile(ledger: Ledger, progress: Progress, now: Date): Ledger {
  let changed = false;
  const assignments = ledger.assignments.map((row) => {
    if (row.status === "claimed" || row.status === "claimed-late") return row;

    const evidence = getEvidenceSince(progress, row.snapshot.kind, row.snapshot.ref, row.assignedAt);
    const assignedDay = dayNumber(row.localDate);
    if (evidence) {
      const evidenceDay = dayNumber(localDateIn(new Date(evidence.completedAt), row.timeZone));
      const late = evidenceDay - assignedDay;
      const evidenceRef = { kind: evidence.kind, ref: evidence.ref, completedAt: evidence.completedAt };
      if (row.status === "assigned" && late <= 0) {
        changed = true;
        return { ...row, status: "claimed" as const, claimedAt: evidence.completedAt, evidenceRef };
      }
      if (late <= LATE_CLAIM_DAYS) {
        changed = true;
        return { ...row, status: "claimed-late" as const, claimedAt: evidence.completedAt, evidenceRef };
      }
    }

    if (row.status === "assigned" && dayNumber(localDateIn(now, row.timeZone)) > assignedDay) {
      changed = true;
      return { ...row, status: "expired" as const };
    }
    return row;
  });
  return changed ? { ...ledger, assignments } : ledger;
}

/** Keep the most recent rows; fold older ones into per-rank totals (§8). */
export function compact(ledger: Ledger, keep = MAX_LEDGER_ASSIGNMENTS): Ledger {
  if (ledger.assignments.length <= keep) return ledger;
  const sorted = [...ledger.assignments].sort(byDate);
  const old = sorted.slice(0, sorted.length - keep);
  const archived = structuredClone(ledger.archived);
  for (const row of old) {
    const totals = archived[row.snapshot.rank];
    if (row.status === "claimed") totals.claimed++;
    else if (row.status === "claimed-late") totals.claimedLate++;
    else totals.expired++;
    if (row.status === "claimed" || row.status === "claimed-late") totals.points += row.snapshot.reward.points;
  }
  return { ...ledger, assignments: sorted.slice(sorted.length - keep), archived };
}

/**
 * Today's assignment, creating it at most once per local date (§4). The
 * caller persists the returned ledger before showing the assignment.
 *
 * - An existing row for today is returned unchanged, whatever the catalog
 *   or time zone now says.
 * - If today is earlier than the latest assigned date (clock moved back, or
 *   a time-zone change crossed midnight westward), the latest row is shown
 *   and nothing is created or rewritten.
 * - Days on which this was never called get no row.
 */
export function ensureToday(ledger: Ledger, context: LedgerContext): { ledger: Ledger; today: Today } {
  const { now, timeZone, bounties, catalogVersion, progress } = context;
  const localDate = localDateIn(now, timeZone);
  let next = reconcile(ledger, progress, now);

  const latest = next.assignments.reduce<Assignment | undefined>(
    (max, row) => (!max || row.localDate > max.localDate ? row : max),
    undefined
  );
  if (latest && latest.localDate > localDate) {
    return { ledger: next, today: { kind: "clock-behind", localDate, assignment: latest } };
  }

  const existing = next.assignments.find((row) => row.localDate === localDate);
  if (existing) return { ledger: next, today: { kind: "assigned", localDate, assignment: existing, created: false } };

  const selection = selectBounty({
    learnerSeed: next.learnerSeed,
    localDate,
    bounties,
    catalogVersion,
    history: getHistory(next),
    claimsByRank: getClaimsByRank(next),
    progress,
  });
  if (!selection.bounty) {
    return { ledger: next, today: { kind: "none-eligible", localDate, rank: selection.reason.rank } };
  }

  const assignment: Assignment = {
    localDate,
    timeZone,
    bountyId: selection.bounty.id,
    catalogVersion,
    assignedAt: now.toISOString(),
    snapshot: snapshotOf(selection.bounty),
    reason: { code: selection.reason.code, rank: selection.reason.rank, tierSize: selection.reason.tierSize },
    status: "assigned",
  };
  next = compact({ ...next, assignments: [...next.assignments, assignment].sort(byDate) });
  return { ledger: next, today: { kind: "assigned", localDate, assignment, created: true } };
}
