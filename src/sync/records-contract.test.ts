/**
 * The sync record contract (#172): the browser and the learner log
 * (services/log/tests/test_contract.py) accept and refuse the same records,
 * from one shared file. The log refuses a whole batch if one record breaks
 * its rules, so a record this device writes must always fit them.
 */
import { describe, expect, it } from "vitest";

import fixtures from "../../services/log/contract/records.json";
import { snapshotOf } from "../bounties/ledger";
import { bounties } from "../content/bounties";
import { heavyYear } from "../progress/testing/heavy-year";
import { candidateRecords, recordsFrom, SyncRecordSchema, validRecords, withIds } from "./records";

describe("shared sync record fixtures", () => {
  it.each(Object.entries(fixtures.accepted))("accepts the %s, unchanged", (_name, record) => {
    const parsed = SyncRecordSchema.safeParse(record);
    expect(parsed.error?.issues ?? []).toEqual([]);
    expect(parsed.data).toEqual(record);
  });

  it.each(Object.entries(fixtures.rejected))("refuses the %s", (_name, record) => {
    expect(SyncRecordSchema.safeParse(record).success).toBe(false);
    expect(validRecords([record]).skipped).toBe(1);
  });
});

describe("what this device sends", () => {
  it("fits the log's rules for a heavy year of progress", () => {
    const progress = withIds(heavyYear());
    const candidates = candidateRecords(progress, null);
    expect(candidates.length).toBeGreaterThan(2000);
    expect(recordsFrom(progress, null)).toHaveLength(candidates.length);
  });

  it("can describe every bounty in a ledger row the log takes", () => {
    for (const bounty of bounties) {
      const record = {
        kind: "bounty-assignment",
        body: {
          localDate: "2026-12-07",
          timeZone: "Pacific/Chatham",
          catalogVersion: 3,
          assignedAt: "2026-12-07T09:00:00.000Z",
          snapshot: snapshotOf(bounty),
          status: "assigned",
        },
      };
      expect(SyncRecordSchema.safeParse(record).error?.issues ?? [], bounty.id).toEqual([]);
    }
  });

  it("leaves out a record the log would refuse, and sends the rest", () => {
    const progress = withIds(heavyYear());
    const [slug, lesson] = Object.entries(progress.lessons)[0];
    const bad = { ...lesson.challengeAttempts[0], verdict: "v".repeat(41) };
    const broken = { ...progress, lessons: { ...progress.lessons, [slug]: { ...lesson, challengeAttempts: [bad, ...lesson.challengeAttempts.slice(1)] } } };
    expect(recordsFrom(broken, null)).toHaveLength(candidateRecords(broken, null).length - 1);
  });
});
