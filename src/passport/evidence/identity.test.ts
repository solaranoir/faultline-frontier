import { describe, expect, it } from "vitest";

import { canonicalId, dedupe, mergeIncoming, relabelImported } from "./identity";
import type { EvidenceRecord } from "./types";

const record = (attempt: string, passed: boolean, over: Partial<EvidenceRecord> = {}): EvidenceRecord => {
  const source = { kind: "quiz" as const, id: "recovery-stampede", attempt };
  return {
    id: canonicalId(source),
    schemaVersion: 1,
    source,
    origin: "native",
    verification: "automated-assessment",
    integrity: "validated",
    observedAt: "2027-03-01T00:00:00.000Z",
    recordedAt: "2027-03-01T00:00:00.000Z",
    outcome: { kind: "assessment", passed, score: passed ? 100 : 0 },
    ...over,
  };
};

describe("canonical identity (P6-04-07)", () => {
  it("is kind, id, version and attempt, never a title", () => {
    expect(canonicalId({ kind: "lab-run", id: "recovery-stampede", version: "half-open-stampede@1", attempt: "a" })).toBe(
      "lab-run:recovery-stampede:half-open-stampede%401:a",
    );
    expect(canonicalId({ kind: "lesson", id: "recovery-stampede" })).toBe("lesson:recovery-stampede::");
  });

  it("can't be forged by a separator inside a part", () => {
    expect(canonicalId({ kind: "quiz", id: "a:b", attempt: "c" })).not.toBe(canonicalId({ kind: "quiz", id: "a", version: "b", attempt: "c" }));
  });
});

describe("dedupe and quarantine (P6-04-08)", () => {
  it("keeps exact duplicates once", () => {
    const merged = dedupe([record("1", true), record("1", true), record("2", false)]);
    expect(merged.records.map((r) => r.source.attempt)).toEqual(["1", "2"]);
    expect(merged.duplicates).toEqual([record("1", true).id]);
    expect(merged.quarantined).toEqual([]);
  });

  it("quarantines conflicting outcomes for one identity, without picking a winner", () => {
    const merged = dedupe([record("1", true), record("1", false), record("2", true)]);
    expect(merged.records.map((r) => r.source.attempt)).toEqual(["2"]);
    expect(merged.quarantined).toEqual([{ id: record("1", true).id, candidates: [record("1", true), record("1", false)] }]);
  });
});

describe("imports", () => {
  it("are forcibly relabelled imported and unverified, whatever they claim", () => {
    expect(relabelImported(record("1", true))).toMatchObject({ origin: "imported", integrity: "unverified", verification: "automated-assessment" });
    const reflection = record("1", true, { origin: "reflection", integrity: "validated" });
    expect(relabelImported(reflection)).toMatchObject({ origin: "reflection", integrity: "unverified" });
  });

  it("skip exact duplicates, never overwrite native evidence, and quarantine conflicts", () => {
    const native = [record("1", true), record("2", false)];
    const merged = mergeIncoming(native, [record("1", true), record("2", true), record("3", true)]);
    expect(merged.duplicates).toEqual([record("1", true).id]);
    expect(merged.additions.map((r) => [r.source.attempt, r.origin])).toEqual([["3", "imported"]]);
    expect(merged.quarantined).toHaveLength(1);
    expect(merged.quarantined[0].candidates.map((r) => r.origin)).toEqual(["native", "imported"]);
    // The native record stands as it was.
    expect(merged.records.find((r) => r.source.attempt === "2")).toBe(native[1]);
  });
});
