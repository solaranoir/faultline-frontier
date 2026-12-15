import { describe, expect, it } from "vitest";

import type { Progress } from "../../progress/progress-schema";
import { heavyYear } from "../../progress/testing/heavy-year";
import { addReflection, deleteEvidence, emptyLedger } from "../persistence/ledger";
import { buildEvidenceIndex, canonicalId, MAX_EVIDENCE_RECORDS, type EvidenceIndex } from "./index";

const T = "2027-03-01T00:00:00.000Z";
const RID = "00000000-0000-4000-8000-000000000001";
const known = (index: EvidenceIndex) => {
  if (index.status !== "known") throw new Error("expected a known index");
  return index;
};

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.freeze(value);
    for (const item of Object.values(value)) deepFreeze(item);
  }
  return value;
}

const small = (): Progress => ({
  version: 1,
  lessons: {
    "recovery-stampede": {
      lessonCompletedAt: "2027-03-01T00:01:00.000Z",
      quizAttempts: [{ id: "00000000-0000-4000-8000-000000000002", score: 100, passed: true, completedAt: "2027-03-01T00:02:00.000Z" }],
      challengeAttempts: [],
    },
  },
});

describe("the evidence index", () => {
  it("is unknown, not empty, when progress couldn't be read", () => {
    expect(buildEvidenceIndex(small(), "unavailable", emptyLedger())).toEqual({ status: "unknown" });
  });

  it("merges every adapter with the ledger's reflections, oldest first", () => {
    const ledger = addReflection(emptyLedger(), { id: RID, text: "Probes first.", createdAt: T });
    const index = known(buildEvidenceIndex(small(), "loaded", ledger));
    expect(index.records.map((r) => r.source.kind)).toEqual(["reflection", "lesson", "quiz"]);
    expect(index.quarantined).toEqual([]);
    expect(index.truncated).toBe(false);
  });

  it("hides suppressed evidence, and reports what it hid", () => {
    const lesson = canonicalId({ kind: "lesson", id: "recovery-stampede" });
    const ledger = deleteEvidence(deleteEvidence(emptyLedger(), lesson, T), "no-such-record", T);
    const index = known(buildEvidenceIndex(small(), "loaded", ledger));
    expect(index.records.map((r) => r.source.kind)).toEqual(["quiz"]);
    expect(index.suppressed).toEqual([lesson]);
  });

  it("quarantines a conflict inside progress rather than picking a winner", () => {
    const progress = small();
    const [attempt] = progress.lessons["recovery-stampede"].quizAttempts;
    progress.lessons["recovery-stampede"].quizAttempts.push({ ...attempt, passed: false, score: 0 });
    const index = known(buildEvidenceIndex(progress, "loaded", emptyLedger()));
    expect(index.records.map((r) => r.source.kind)).toEqual(["lesson"]);
    expect(index.quarantined).toHaveLength(1);
    expect(index.quarantined[0].candidates).toHaveLength(2);
  });

  it("reads a worst-case year without writing to it, within the 10,000-record budget, all validated", () => {
    const progress = deepFreeze(heavyYear());
    const before = JSON.stringify(progress);
    const index = known(buildEvidenceIndex(progress, "loaded", emptyLedger()));
    expect(JSON.stringify(progress)).toBe(before);
    expect(index.records.length).toBeGreaterThan(1_000);
    expect(index.records.length).toBeLessThan(MAX_EVIDENCE_RECORDS);
    expect(index.truncated).toBe(false);
    // The fixture's lab runs name a placeholder lab, so only they are unavailable.
    const unavailable = index.records.filter((r) => r.integrity !== "validated");
    expect(new Set(unavailable.map((r) => r.source.kind))).toEqual(new Set(["lab-run"]));
    expect(index.records.every((r) => r.origin === "native")).toBe(true);
  });

  it(`keeps the newest ${MAX_EVIDENCE_RECORDS} records when there are more`, () => {
    const attempts = Array.from({ length: MAX_EVIDENCE_RECORDS + 5 }, (_, n) => ({
      id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
      score: 100,
      passed: true,
      completedAt: new Date(Date.UTC(2027, 0, 1) + n * 1000).toISOString(),
    }));
    const progress: Progress = { version: 1, lessons: { "recovery-stampede": { quizAttempts: attempts, challengeAttempts: [] } } };
    const index = known(buildEvidenceIndex(progress, "loaded", emptyLedger()));
    expect(index.truncated).toBe(true);
    expect(index.records).toHaveLength(MAX_EVIDENCE_RECORDS);
    expect(index.records[0].observedAt).toBe(attempts[5].completedAt);
  });
});
