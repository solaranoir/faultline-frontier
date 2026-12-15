import { describe, expect, it } from "vitest";

import { createLedger, type Assignment } from "../bounties/ledger-schema";
import { ProgressSchema, type Progress } from "../progress/progress-schema";
import {
  applyToLedger,
  applyToProgress,
  derivedId,
  fingerprint,
  mergeAssignment,
  recordsFrom,
  stableJson,
  validRecords,
  withIds,
  type SyncRecord,
} from "./records";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const at = (minute: number) => new Date(Date.UTC(2027, 2, 1, 0, minute)).toISOString();

const progress = (): Progress => ({
  version: 1,
  lessons: {
    "stale-marshal": {
      lessonCompletedAt: at(0),
      quizAttempts: [{ id: id(1), score: 50, passed: false, completedAt: at(1), answers: { q1: { chosen: ["a"], correct: false } } }],
      challengeAttempts: [{ id: id(2), score: 100, passed: true, verdict: "accepted", completedAt: at(2), tests: { t1: "passed" } }],
      labRuns: [
        {
          id: id(3),
          labId: "lab",
          model: { id: "m", version: 1 },
          seed: 1,
          controls: { x: 1 },
          status: "completed",
          goals: { g1: "met" },
          assertions: { a1: "passed", a2: "inconclusive" },
          traceHash: "0a1b2c3d",
          workload: "9f8e7d6c",
          completedAt: at(3),
        },
      ],
    },
  },
});

const row = (localDate: string, assignedAt: string, status: Assignment["status"] = "assigned"): Assignment => ({
  localDate,
  timeZone: "UTC",
  catalogVersion: 1,
  assignedAt,
  snapshot: { title: "t", kind: "quiz", ref: "stale-marshal", rank: "greenhorn", reward: { title: "r", points: 10 } },
  status,
  ...(status.startsWith("claimed") ? { evidenceRef: { completedAt: assignedAt } } : {}),
});

describe("sync records", () => {
  it("a fresh device rebuilds the same progress from another's records", () => {
    const records = recordsFrom(progress(), null);
    expect(records.map((r) => r.kind)).toEqual(["quiz-attempt", "challenge-attempt", "lab-run", "completion"]);
    const rebuilt = applyToProgress({ version: 1, lessons: {} }, validRecords(JSON.parse(JSON.stringify(records))).records);
    expect(ProgressSchema.parse(rebuilt)).toEqual(ProgressSchema.parse(progress()));
  });

  it("keeps lab assertion outcomes, and skips runs with unknown or too many outcomes", () => {
    const [run] = recordsFrom(progress(), null).filter((r) => r.kind === "lab-run");
    const withAssertions = (assertions: unknown) => ({ ...run, body: { ...run.body, assertions } });
    const many = Object.fromEntries(Array.from({ length: 21 }, (_, n) => [`a${n}`, "passed"]));
    const result = validRecords([run, withAssertions({ a1: "held" }), withAssertions(many)]);
    expect(result.records).toEqual([run]);
    expect(result.skipped).toBe(2);
  });

  it("merging is idempotent and never duplicates an attempt", () => {
    const records = recordsFrom(progress(), null);
    const once = applyToProgress(progress(), records);
    expect(applyToProgress(once, records)).toEqual(once);
    expect(once.lessons["stale-marshal"].quizAttempts).toHaveLength(1);
  });

  it("unions attempts from two devices in time order", () => {
    const other: Progress = {
      version: 1,
      lessons: { "stale-marshal": { quizAttempts: [{ id: id(9), score: 100, passed: true, completedAt: at(0) }], challengeAttempts: [] } },
    };
    const merged = applyToProgress(progress(), recordsFrom(other, null));
    expect(merged.lessons["stale-marshal"].quizAttempts.map((a) => a.id)).toEqual([id(9), id(1)]);
  });

  it("keeps the earliest completion, comparing instants", () => {
    const later: SyncRecord = { kind: "completion", slug: "stale-marshal", body: { which: "lesson", at: at(5) } };
    const earlier: SyncRecord = { kind: "completion", slug: "stale-marshal", body: { which: "lesson", at: "2027-02-28T23:00:00.000Z" } };
    expect(applyToProgress(progress(), [later]).lessons["stale-marshal"].lessonCompletedAt).toBe(at(0));
    expect(applyToProgress(progress(), [earlier]).lessons["stale-marshal"].lessonCompletedAt).toBe("2027-02-28T23:00:00.000Z");
  });

  it("gives older attempts the same derived ID every time", () => {
    const old: Progress = {
      version: 1,
      lessons: { "stale-marshal": { quizAttempts: [{ score: 50, passed: false, completedAt: at(1) }], challengeAttempts: [] } },
    };
    const a = withIds(old);
    expect(a.lessons["stale-marshal"].quizAttempts[0].id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(withIds(old)).toEqual(a);
    expect(withIds(a)).toBe(a);
    expect(derivedId("x", "1")).not.toBe(derivedId("x", "2"));
  });

  it("fingerprints ignore key order and change with content", () => {
    const [record] = recordsFrom(progress(), null);
    const shuffled = JSON.parse(stableJson(record).split("").join("")) as SyncRecord;
    expect(fingerprint(shuffled)).toBe(fingerprint(record));
    const changed = { ...record, body: { ...record.body, score: 51 } } as SyncRecord;
    expect(fingerprint(changed)).not.toBe(fingerprint(record));
  });

  it("skips records this device can't store, without applying them", () => {
    const [good] = recordsFrom(progress(), null);
    const result = validRecords([
      good,
      { ...good, body: { ...good.body, completedAt: "2027-03-01T00:00:00+02:00" } },
      { kind: "future-kind", body: {} },
      { ...good, slug: "../x" },
    ]);
    expect(result).toEqual({ records: [good], skipped: 3 });
  });

  describe("bounty rows", () => {
    it("keep the earliest row with the furthest-forward status", () => {
      const early = row("2027-03-01", at(0));
      const late = row("2027-03-01", at(5), "claimed");
      expect(mergeAssignment(early, late)).toEqual({ ...early, status: "claimed", evidenceRef: late.evidenceRef });
      expect(mergeAssignment(late, early)).toEqual(mergeAssignment(early, late));
      expect(mergeAssignment(row("2027-03-01", at(0), "expired"), row("2027-03-01", at(1)))).toMatchObject({ status: "expired" });
    });

    it("take the first-synced seed and stay sorted by date", () => {
      const ledger = { ...createLedger(5), assignments: [row("2027-03-02", at(0))] };
      const merged = applyToLedger(ledger, [
        { kind: "bounty-seed", body: { learnerSeed: 7 } },
        { kind: "bounty-assignment", body: row("2027-03-01", at(0)) },
      ]);
      expect(merged.learnerSeed).toBe(7);
      expect(merged.assignments.map((a) => a.localDate)).toEqual(["2027-03-01", "2027-03-02"]);
    });

    it("skip rows older than this device's window once it has archived any", () => {
      const ledger = createLedger(5);
      ledger.assignments = [row("2027-03-02", at(0))];
      ledger.archived.greenhorn.claimed = 1;
      const merged = applyToLedger(ledger, [{ kind: "bounty-assignment", body: row("2027-03-01", at(0)) }]);
      expect(merged.assignments.map((a) => a.localDate)).toEqual(["2027-03-02"]);
    });
  });
});
