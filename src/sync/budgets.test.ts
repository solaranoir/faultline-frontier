import { describe, expect, it } from "vitest";

import { createLedger, MAX_LEDGER_ASSIGNMENTS, type Ledger } from "../bounties/ledger-schema";
import { heavyYear } from "../progress/testing/heavy-year";
import { batches, MAX_BATCH_RECORDS } from "./log-client";
import { fingerprint, recordsFrom } from "./records";
import { newSyncState } from "./sync-state";

/** ADR 0004 §8: push batches under 256 KB; about 2,000 rows per heavy learner a year. */
function fullLedger(): Ledger {
  const ledger = createLedger(1);
  for (let day = 0; day < MAX_LEDGER_ASSIGNMENTS; day++) {
    const date = new Date(Date.UTC(2027, 0, 1 + day)).toISOString();
    ledger.assignments.push({
      localDate: date.slice(0, 10),
      timeZone: "Europe/London",
      catalogVersion: 1,
      assignedAt: date,
      snapshot: { title: "Stop the stale marshal", kind: "challenge", ref: "stale-marshal", rank: "deputy", reward: { title: "Fencing token", points: 25 } },
      reason: { code: "fresh-at-rank", rank: "deputy", tierSize: 12 },
      status: "claimed",
      evidenceRef: { completedAt: date },
    });
  }
  return ledger;
}

describe("sync budgets", () => {
  it("a heavy year's first sync fits the batch limits and the expected row count", () => {
    const records = recordsFrom(heavyYear(), fullLedger());
    const total = new TextEncoder().encode(JSON.stringify(records)).length;
    const split = batches(records);
    const largest = Math.max(...split.map((b) => new TextEncoder().encode(JSON.stringify({ records: b })).length));
    const state = newSyncState("00000000-0000-4000-8000-000000000000", "A".repeat(26));
    const stateBytes = JSON.stringify({ ...state, pushed: records.map(fingerprint) }).length;
    console.log(
      `MEASURE first sync of a heavy year: ${records.length} records, ${(total / 1024).toFixed(1)} KB in ${split.length} batches (largest ${(largest / 1024).toFixed(1)} KB, budget 256 KB); sync state ${(stateBytes / 1024).toFixed(1)} KB`
    );
    expect(largest).toBeLessThan(256 * 1024);
    expect(split.every((b) => b.length <= MAX_BATCH_RECORDS)).toBe(true);
    expect(records.length).toBeLessThan(3000);
  });
});
