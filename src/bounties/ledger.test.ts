import { describe, expect, it } from "vitest";

import { BOUNTY_CATALOG_VERSION, bounties } from "../content/bounties";
import { EMPTY_PROGRESS, type Progress } from "../progress/progress-schema";
import { REWARD_POINTS, type BountyKind } from "../schemas/bounty";
import {
  compact,
  ensureToday,
  getClaimsByRank,
  getTotalPoints,
  localDateIn,
  reconcile,
  type LedgerContext,
} from "./ledger";
import {
  createLedger,
  LATE_CLAIM_DAYS,
  LedgerSchema,
  MAX_LEDGER_ASSIGNMENTS,
  type Assignment,
  type Ledger,
} from "./ledger-schema";

const NY = "America/New_York";
/** ADR 0003 §8, as measured in #138: a typical full year, and the worst case. */
const LEDGER_TYPICAL_BYTES = 200 * 1024;
const LEDGER_MAX_BYTES = 256 * 1024;
const TOKYO = "Asia/Tokyo";
const LA = "America/Los_Angeles";
const SEED = 0x5eed1234;

const empty = (): Progress => ({ ...EMPTY_PROGRESS, lessons: {} });

function context(iso: string, timeZone = NY, progress: Progress = empty()): LedgerContext {
  return { now: new Date(iso), timeZone, bounties, catalogVersion: BOUNTY_CATALOG_VERSION, progress };
}

/** Record a passing attempt for an activity, as the app would. */
function withEvidence(progress: Progress, kind: BountyKind, ref: string, completedAt: string): Progress {
  const lesson = progress.lessons[ref] ?? { quizAttempts: [], challengeAttempts: [] };
  const next = { ...lesson };
  if (kind === "quiz") next.quizAttempts = [...lesson.quizAttempts, { score: 100, passed: true, completedAt }];
  if (kind === "challenge")
    next.challengeAttempts = [...lesson.challengeAttempts, { score: 100, passed: true, verdict: "accepted", completedAt }];
  if (kind === "lab")
    next.labRuns = [
      ...(lesson.labRuns ?? []),
      {
        labId: `${ref}-lab`,
        model: { id: ref, version: 1 },
        seed: 1,
        controls: {},
        status: "completed",
        goals: { goal: "met" },
        traceHash: "00000000",
        completedAt,
      },
    ];
  return { ...progress, lessons: { ...progress.lessons, [ref]: next } };
}

const evidenceFor = (progress: Progress, row: Assignment, completedAt: string) =>
  withEvidence(progress, row.snapshot.kind, row.snapshot.ref, completedAt);

function assign(ledger: Ledger, ctx: LedgerContext) {
  const result = ensureToday(ledger, ctx);
  if (result.today.kind !== "assigned") throw new Error(`expected an assignment, got ${result.today.kind}`);
  return { ledger: result.ledger, row: result.today.assignment, created: result.today.created };
}

/** The fields history must never rewrite (everything except status, claimedAt, evidenceRef). */
function frozen(row: Assignment) {
  const rest: Partial<Assignment> = { ...row };
  delete rest.status;
  delete rest.claimedAt;
  delete rest.evidenceRef;
  return rest;
}

const STATUS_ORDER = { assigned: 0, expired: 1, claimed: 2, "claimed-late": 2 } as const;

describe("localDateIn", () => {
  it("uses the given time zone, not the device's", () => {
    const instant = new Date("2027-03-10T03:30:00Z");
    expect(localDateIn(instant, NY)).toBe("2027-03-09");
    expect(localDateIn(instant, TOKYO)).toBe("2027-03-10");
    expect(localDateIn(instant, "UTC")).toBe("2027-03-10");
  });
});

describe("ensureToday", () => {
  it("creates today's assignment once and returns the same record afterwards", () => {
    const first = assign(createLedger(SEED), context("2027-03-10T14:00:00-05:00"));
    expect(first.created).toBe(true);
    expect(first.row).toMatchObject({ localDate: "2027-03-10", timeZone: NY, status: "assigned" });
    expect(first.row.catalogVersion).toBe(BOUNTY_CATALOG_VERSION);
    expect(first.row.assignedAt).toBe("2027-03-10T19:00:00.000Z");
    expect(first.row.snapshot.reward.points).toBe(REWARD_POINTS[first.row.snapshot.rank]);
    expect(first.row.reason?.code).toBe("fresh-at-rank");
    expect(LedgerSchema.safeParse(first.ledger).success).toBe(true);

    const again = assign(first.ledger, context("2027-03-10T22:00:00-05:00"));
    expect(again.created).toBe(false);
    expect(again.row).toEqual(first.row);
    expect(again.ledger.assignments).toHaveLength(1);
  });

  it("keeps an assigned day even when the catalog changes", () => {
    const first = assign(createLedger(SEED), context("2027-03-10T09:00:00-05:00"));
    const retired = bounties.map((bounty) => (bounty.id === first.row.bountyId ? { ...bounty, active: false } : bounty));
    const again = assign(first.ledger, { ...context("2027-03-10T10:00:00-05:00"), bounties: retired, catalogVersion: 99 });
    expect(again.row).toEqual(first.row);
  });

  it("keeps a retired bounty's history row readable from its snapshot", () => {
    const first = assign(createLedger(SEED), context("2027-03-10T09:00:00-05:00"));
    const withoutIt = bounties.filter((bounty) => bounty.id !== first.row.bountyId);
    const next = assign(first.ledger, { ...context("2027-03-11T09:00:00-05:00"), bounties: withoutIt });
    const old = next.ledger.assignments.find((row) => row.localDate === "2027-03-10")!;
    expect(old.snapshot).toEqual(first.row.snapshot);
    expect(old.snapshot.title.length).toBeGreaterThan(0);
  });

  it("records nothing for days on which the board was never opened", () => {
    let ledger = assign(createLedger(SEED), context("2027-03-01T09:00:00-05:00")).ledger;
    ledger = assign(ledger, context("2027-03-06T09:00:00-05:00")).ledger;
    expect(ledger.assignments.map((row) => row.localDate)).toEqual(["2027-03-01", "2027-03-06"]);
    expect(ledger.assignments[0].status).toBe("expired");
  });

  it("does not reassign or rewrite anything when the clock moves backwards", () => {
    let ledger = assign(createLedger(SEED), context("2027-03-10T09:00:00-05:00")).ledger;
    ledger = assign(ledger, context("2027-03-12T09:00:00-05:00")).ledger;
    const before = structuredClone(ledger);

    const result = ensureToday(ledger, context("2027-03-11T09:00:00-05:00"));
    expect(result.today.kind).toBe("clock-behind");
    if (result.today.kind !== "clock-behind") return;
    expect(result.today.assignment.localDate).toBe("2027-03-12");
    expect(result.ledger.assignments.map(frozen)).toEqual(before.assignments.map(frozen));
    expect(result.ledger.assignments).toHaveLength(2);
    // The latest day is not expired by a clock that is behind it.
    expect(result.ledger.assignments[1].status).toBe("assigned");

    // Even on a date that has a row, a clock behind the latest day shows the latest.
    const earlier = ensureToday(ledger, context("2027-03-10T20:00:00-05:00"));
    expect(earlier.today).toMatchObject({ kind: "clock-behind", assignment: ledger.assignments[1] });
    expect(earlier.ledger.assignments.map(frozen)).toEqual(before.assignments.map(frozen));
  });

  it("keeps the saved date's assignment after a time-zone change", () => {
    // 21:00 in New York on the 10th is 10:00 on the 11th in Tokyo.
    const ny = assign(createLedger(SEED), context("2027-03-10T21:00:00-05:00", NY));
    // Still the 10th in Los Angeles: same day, same record, time zone unchanged.
    const la = assign(ny.ledger, context("2027-03-10T23:00:00-05:00", LA));
    expect(la.created).toBe(false);
    expect(la.row).toEqual(ny.row);
    expect(la.row.timeZone).toBe(NY);

    // Flying to Tokyo, where it is already the 11th, starts the 11th.
    const tokyo = assign(ny.ledger, context("2027-03-10T21:30:00-05:00", TOKYO));
    expect(tokyo.created).toBe(true);
    expect(tokyo.row).toMatchObject({ localDate: "2027-03-11", timeZone: TOKYO });

    // Back in Los Angeles (still the 10th there): the 11th stays the latest, nothing is created.
    const back = ensureToday(tokyo.ledger, context("2027-03-10T22:00:00-05:00", LA));
    expect(back.today).toMatchObject({ kind: "clock-behind", assignment: tokyo.row });
    expect(back.ledger.assignments).toHaveLength(2);
  });

  it("rolls over at local midnight", () => {
    const night = assign(createLedger(SEED), context("2027-03-10T23:59:59-05:00"));
    const morning = assign(night.ledger, context("2027-03-11T00:00:00-05:00"));
    expect(morning.created).toBe(true);
    expect(morning.row.localDate).toBe("2027-03-11");
    expect(morning.ledger.assignments[0].status).toBe("expired");
  });

  it("handles DST transitions as calendar days", () => {
    // Spring forward: 2027-03-14 02:00 EST → 03:00 EDT (a 23-hour day).
    let ledger = assign(createLedger(SEED), context("2027-03-13T23:30:00-05:00")).ledger;
    const spring = assign(ledger, context("2027-03-14T00:30:00-05:00"));
    expect(spring.row.localDate).toBe("2027-03-14");
    const sameDay = assign(spring.ledger, context("2027-03-14T23:30:00-04:00"));
    expect(sameDay.created).toBe(false);
    ledger = assign(sameDay.ledger, context("2027-03-15T00:10:00-04:00")).ledger;
    expect(ledger.assignments.map((row) => row.localDate)).toEqual(["2027-03-13", "2027-03-14", "2027-03-15"]);

    // Fall back: 01:30 happens twice on 2027-11-07; both are the same day.
    const fall = assign(createLedger(SEED), context("2027-11-07T01:30:00-04:00"));
    const repeat = assign(fall.ledger, context("2027-11-07T01:30:00-05:00"));
    expect(repeat.created).toBe(false);
    expect(repeat.ledger.assignments).toHaveLength(1);
  });

  it("returns none-eligible without writing a row", () => {
    const result = ensureToday(createLedger(SEED), { ...context("2027-03-10T09:00:00-05:00"), bounties: [] });
    expect(result.today).toEqual({ kind: "none-eligible", localDate: "2027-03-10", rank: "greenhorn" });
    expect(result.ledger.assignments).toHaveLength(0);
  });
});

describe("reconcile", () => {
  it("claims on the assigned date, once", () => {
    const { ledger, row } = assign(createLedger(SEED), context("2027-03-10T09:00:00-05:00"));
    const progress = evidenceFor(empty(), row, "2027-03-10T20:00:00.000Z");
    const claimed = reconcile(ledger, progress, new Date("2027-03-10T21:00:00Z"));
    expect(claimed.assignments[0]).toMatchObject({
      status: "claimed",
      claimedAt: "2027-03-10T20:00:00.000Z",
      evidenceRef: { kind: row.snapshot.kind, ref: row.snapshot.ref, completedAt: "2027-03-10T20:00:00.000Z" },
    });

    // Running it again changes nothing, even with more evidence.
    const more = evidenceFor(progress, row, "2027-03-10T22:00:00.000Z");
    const twice = reconcile(claimed, more, new Date("2027-03-12T00:00:00Z"));
    expect(twice).toBe(claimed);
    expect(getClaimsByRank(twice)[row.snapshot.rank]).toBe(1);
  });

  it("ignores evidence from before the assignment", () => {
    const { ledger, row } = assign(createLedger(SEED), context("2027-03-10T09:00:00-05:00"));
    const progress = evidenceFor(empty(), row, "2027-03-10T13:59:59.000Z");
    expect(reconcile(ledger, progress, new Date("2027-03-10T15:00:00Z")).assignments[0].status).toBe("assigned");
  });

  it("expires a past unclaimed day the first time the board is opened after it", () => {
    const { ledger } = assign(createLedger(SEED), context("2027-03-10T09:00:00-05:00"));
    expect(reconcile(ledger, empty(), new Date("2027-03-11T04:59:00Z")).assignments[0].status).toBe("assigned");
    expect(reconcile(ledger, empty(), new Date("2027-03-11T05:00:00Z")).assignments[0].status).toBe("expired");
  });

  it("claims late within seven days, judged in the assignment's time zone", () => {
    const { ledger, row } = assign(createLedger(SEED), context("2027-03-10T09:00:00-05:00"));
    const expired = reconcile(ledger, empty(), new Date("2027-03-12T12:00:00Z"));
    expect(expired.assignments[0].status).toBe("expired");

    // 23:30 New York time on the 17th (seven days later) is the 18th in UTC.
    const lastDay = "2027-03-18T03:30:00.000Z";
    const late = reconcile(expired, evidenceFor(empty(), row, lastDay), new Date("2027-03-18T04:00:00Z"));
    expect(late.assignments[0]).toMatchObject({ status: "claimed-late", claimedAt: lastDay });
    expect(getClaimsByRank(late)[row.snapshot.rank]).toBe(1);
    expect(getTotalPoints(late)).toBe(row.snapshot.reward.points);
  });

  it("goes straight to claimed-late when the board was not open in between", () => {
    const { ledger, row } = assign(createLedger(SEED), context("2027-03-10T09:00:00-05:00"));
    const progress = evidenceFor(empty(), row, "2027-03-12T15:00:00.000Z");
    expect(reconcile(ledger, progress, new Date("2027-03-13T12:00:00Z")).assignments[0].status).toBe("claimed-late");
  });

  it("leaves expired final after the late window", () => {
    const { ledger, row } = assign(createLedger(SEED), context("2027-03-10T09:00:00-05:00"));
    const expired = reconcile(ledger, empty(), new Date("2027-03-11T12:00:00Z"));
    const tooLate = new Date(Date.parse("2027-03-10T12:00:00-05:00") + (LATE_CLAIM_DAYS + 1) * 86_400_000);
    const after = reconcile(expired, evidenceFor(empty(), row, tooLate.toISOString()), tooLate);
    expect(after).toBe(expired);
    expect(after.assignments[0].status).toBe("expired");
  });

  it("only ever moves status forward and changes nothing else", () => {
    let ledger = createLedger(SEED);
    let progress = empty();
    const seen = new Map<string, Assignment>();
    for (let day = 0; day < 40; day++) {
      const at = new Date(Date.parse("2027-04-01T09:00:00-04:00") + day * 86_400_000);
      if (day % 3 === 2) continue; // some days the board is never opened
      const result = ensureToday(ledger, { ...context(at.toISOString()), progress });
      ledger = result.ledger;
      if (result.today.kind === "assigned" && day % 4 !== 0) {
        // Claim most days, some on the day and some up to 9 days later.
        const lag = (day * 7) % 10;
        const done = new Date(at.getTime() + lag * 86_400_000 + 3_600_000).toISOString();
        progress = evidenceFor(progress, result.today.assignment, done);
      }
      for (const row of ledger.assignments) {
        const previous = seen.get(row.localDate);
        if (previous) {
          expect(frozen(row)).toEqual(frozen(previous));
          expect(STATUS_ORDER[row.status]).toBeGreaterThanOrEqual(STATUS_ORDER[previous.status]);
          if (previous.status === "claimed" || previous.status === "claimed-late") expect(row).toEqual(previous);
        }
        seen.set(row.localDate, row);
      }
    }
    expect(ledger.assignments.some((row) => row.status === "claimed")).toBe(true);
    expect(ledger.assignments.some((row) => row.status === "expired")).toBe(true);
  });
});

describe("compaction and budget", () => {
  /** A learner who has finished every lesson, so every bounty is assignable. */
  function studied(): Progress {
    const lessons: Progress["lessons"] = {};
    for (const bounty of bounties)
      for (const slug of [...bounty.requires, bounty.ref])
        lessons[slug] = { quizAttempts: [], challengeAttempts: [], lessonCompletedAt: "2026-12-01T00:00:00.000Z" };
    return { ...EMPTY_PROGRESS, lessons };
  }

  /** A year and more of daily visits, claiming most days. */
  function longHistory(days: number) {
    let ledger = createLedger(SEED);
    let progress = studied();
    for (let day = 0; day < days; day++) {
      const at = new Date(Date.parse("2027-01-01T10:00:00-05:00") + day * 86_400_000);
      const result = ensureToday(ledger, { ...context(at.toISOString()), progress });
      ledger = result.ledger;
      if (result.today.kind === "assigned" && day % 5 !== 0) {
        progress = evidenceFor(progress, result.today.assignment, new Date(at.getTime() + 3_600_000).toISOString());
      }
    }
    return reconcile(ledger, progress, new Date("2030-01-01T00:00:00Z"));
  }

  it("keeps the most recent 366 rows and preserves rank claims and points", () => {
    const uncompacted = longHistory(MAX_LEDGER_ASSIGNMENTS + 40);
    expect(uncompacted.assignments).toHaveLength(MAX_LEDGER_ASSIGNMENTS);
    expect(Object.values(uncompacted.archived).some((totals) => totals.claimed + totals.expired > 0)).toBe(true);

    // The same history compacted far harder still reports the same totals.
    const hard = compact(uncompacted, 10);
    expect(hard.assignments).toHaveLength(10);
    expect(getClaimsByRank(hard)).toEqual(getClaimsByRank(uncompacted));
    expect(getTotalPoints(hard)).toBe(getTotalPoints(uncompacted));
    expect(hard.assignments).toEqual(uncompacted.assignments.slice(-10));
  });

  const bytes = (ledger: Ledger) => new TextEncoder().encode(JSON.stringify(ledger)).length;

  it("stays within the size budget at the row limit (ADR 0003 §8)", () => {
    const typical = longHistory(MAX_LEDGER_ASSIGNMENTS + 5);
    expect(LedgerSchema.safeParse(typical).success).toBe(true);
    expect(bytes(typical)).toBeLessThan(LEDGER_TYPICAL_BYTES);

    // Worst case: every row the longest slug and title, the longest common
    // time-zone name, claimed late with an evidence reference.
    const longest = [...bounties].sort((a, b) => b.ref.length - a.ref.length)[0];
    const at = "2027-03-10T14:00:00.000Z";
    const row: Assignment = {
      localDate: "2027-03-10",
      timeZone: "America/Argentina/ComodRivadavia",
      bountyId: longest.id,
      catalogVersion: 999,
      assignedAt: at,
      snapshot: {
        title: "x".repeat(64),
        kind: "challenge",
        ref: longest.ref,
        rank: "marshal",
        reward: { title: "x".repeat(32), points: 50 },
      },
      reason: { code: "familiar-lower-rank", rank: "marshal", tierSize: 999 },
      status: "claimed-late",
      claimedAt: at,
      evidenceRef: { kind: "challenge", ref: longest.ref, completedAt: at },
    };
    const worst: Ledger = {
      ...createLedger(0xffffffff),
      assignments: Array.from({ length: MAX_LEDGER_ASSIGNMENTS }, (_, day) => ({
        ...row,
        localDate: new Date(Date.UTC(2027, 0, 1 + day)).toISOString().slice(0, 10),
      })),
    };
    expect(LedgerSchema.safeParse(worst).success).toBe(true);
    expect(bytes(worst)).toBeLessThan(LEDGER_MAX_BYTES);
  });
});
