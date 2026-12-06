import { describe, expect, it } from "vitest";

import { BOUNTY_CATALOG_VERSION, bounties } from "../content/bounties";
import { learningPath } from "../content/registry";
import { EMPTY_PROGRESS, type Progress } from "../progress/progress-schema";
import { ensureToday } from "./ledger";
import { createLedger, LedgerSchema, type Ledger } from "./ledger-schema";
import { NO_CLAIMS } from "./rank";
import { selectBounty, type AssignmentSummary } from "./scheduler";

/**
 * ADR 0003 §8 budgets, measured for the Phase 4 release gate (#140).
 * Each test logs its measurement ("MEASURE …") for the gate report.
 */

const DAY = 86_400_000;
const dateOf = (offset: number) => new Date(Date.UTC(2027, 0, 1) + offset * DAY).toISOString().slice(0, 10);

function studied(): Progress {
  const lessons: Progress["lessons"] = {};
  for (const { lesson } of learningPath) {
    lessons[lesson.slug] = { quizAttempts: [], challengeAttempts: [], lessonCompletedAt: "2026-12-01T00:00:00.000Z" };
  }
  return { ...EMPTY_PROGRESS, lessons };
}

describe("Bounty Board budgets (ADR 0003 §8)", () => {
  it("selects in under 5 ms with the full catalog and 1,000 history entries", () => {
    const history: AssignmentSummary[] = Array.from({ length: 1000 }, (_, index) => ({
      localDate: dateOf(index),
      bountyId: bounties[index % bounties.length].id,
      status: index % 3 === 0 ? "expired" : "claimed",
    }));
    const input = {
      learnerSeed: 123_456,
      localDate: dateOf(1000),
      bounties,
      catalogVersion: BOUNTY_CATALOG_VERSION,
      history,
      claimsByRank: { ...NO_CLAIMS, greenhorn: 3, deputy: 3 },
      progress: studied(),
    };

    for (let warm = 0; warm < 20; warm++) selectBounty(input);
    const times: number[] = [];
    for (let run = 0; run < 200; run++) {
      const start = performance.now();
      selectBounty(input);
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    const median = times[100];
    const p95 = times[190];
    console.log(`MEASURE selection: median ${median.toFixed(3)} ms, p95 ${p95.toFixed(3)} ms (${bounties.length} bounties, 1000 history entries)`);
    expect(median).toBeLessThan(5);
  });

  it("keeps the ledger well under 120 KB after 365 simulated days", () => {
    let ledger: Ledger = createLedger(99);
    let progress = studied();
    for (let day = 0; day < 365; day++) {
      const now = new Date(Date.UTC(2027, 0, 1, 15) + day * DAY);
      const result = ensureToday(ledger, {
        now,
        timeZone: "America/New_York",
        bounties,
        catalogVersion: BOUNTY_CATALOG_VERSION,
        progress,
      });
      ledger = result.ledger;
      if (result.today.kind === "assigned" && day % 5 !== 0) {
        const { kind, ref } = result.today.assignment.snapshot;
        const completedAt = new Date(now.getTime() + 3_600_000).toISOString();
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
        progress = { ...progress, lessons: { ...progress.lessons, [ref]: next } };
      }
    }
    expect(LedgerSchema.safeParse(ledger).success).toBe(true);
    const bytes = new TextEncoder().encode(JSON.stringify(ledger)).length;
    const archived = Object.values(ledger.archived).reduce((sum, t) => sum + t.claimed + t.claimedLate + t.expired, 0);
    console.log(`MEASURE ledger after 365 days: ${(bytes / 1024).toFixed(1)} KB, ${ledger.assignments.length} rows kept, ${archived} compacted`);
    expect(bytes).toBeLessThan(120 * 1024);
  });
});
