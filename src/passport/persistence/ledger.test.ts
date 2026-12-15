import { describe, expect, it } from "vitest";

import {
  addReflection,
  awardId,
  deleteEvidence,
  emptyLedger,
  LedgerSchema,
  MAX_REFLECTION_CHARS,
  recordAward,
  reflectionEvidence,
  reflectionEvidenceId,
  RESET_EXPLANATION,
  type Ledger,
} from "./ledger";

const T = "2027-03-01T00:00:00.000Z";
const RID = "00000000-0000-4000-8000-000000000001";
const award = { definitionId: "Q-BR-001", version: 1, digest: "f".repeat(64), recordedAt: T, evidenceIds: ["e1", "e2"], origin: "native" as const };

describe("awards", () => {
  it("are recorded once per definition version, idempotently", () => {
    const once = recordAward(emptyLedger(), award);
    expect(recordAward(once, { ...award, evidenceIds: ["other"] })).toBe(once);
    expect(once.awards).toEqual([{ ...award, id: awardId("Q-BR-001", 1), affected: false, redacted: 0 }]);
    expect(recordAward(once, { ...award, version: 2 }).awards).toHaveLength(2);
  });

  it("can't be duplicated even by hand: the schema refuses it", () => {
    const once = recordAward(emptyLedger(), award);
    expect(LedgerSchema.safeParse({ ...once, awards: [...once.awards, ...once.awards] }).success).toBe(false);
  });
});

describe("reflections (P6-04-06)", () => {
  const reflection = { id: RID, text: "Bounded probes kept the cold dependency up.", about: "C-BR-02", createdAt: T };

  it("are self-reports, never verified", () => {
    const [record] = reflectionEvidence(addReflection(emptyLedger(), reflection));
    expect(record).toMatchObject({ id: reflectionEvidenceId(RID), origin: "reflection", verification: "self-report", integrity: "unverified" });
    expect(record.outcome).toEqual({ kind: "reflection", text: reflection.text, about: "C-BR-02" });
  });

  it(`hold at most ${MAX_REFLECTION_CHARS} characters, and can't be empty`, () => {
    expect(() => addReflection(emptyLedger(), { ...reflection, text: "x".repeat(MAX_REFLECTION_CHARS) })).not.toThrow();
    expect(() => addReflection(emptyLedger(), { ...reflection, text: "x".repeat(MAX_REFLECTION_CHARS + 1) })).toThrow();
    expect(() => addReflection(emptyLedger(), { ...reflection, text: "   " })).toThrow();
  });
});

describe("deletion and suppression (P6-04-12)", () => {
  const ledger: Ledger = recordAward(addReflection(emptyLedger(), { id: RID, text: "notes", createdAt: T }), {
    ...award,
    evidenceIds: ["e1", reflectionEvidenceId(RID)],
  });

  it("hides derived evidence with a tombstone and marks the award that cited it", () => {
    const next = deleteEvidence(ledger, "e1", T);
    expect(next.suppressions).toEqual([{ evidenceId: "e1", at: T }]);
    expect(next.awards[0]).toMatchObject({ affected: true, evidenceIds: [reflectionEvidenceId(RID)], redacted: 1 });
    // Deleting it again changes nothing more.
    expect(deleteEvidence(next, "e1", T).suppressions).toHaveLength(1);
  });

  it("removes a reflection's text outright, with no tombstone", () => {
    const next = deleteEvidence(ledger, reflectionEvidenceId(RID), T);
    expect(next.reflections).toEqual([]);
    expect(next.suppressions).toEqual([]);
    expect(next.awards[0]).toMatchObject({ affected: true, evidenceIds: ["e1"], redacted: 1 });
  });

  it("leaves awards that didn't cite it alone", () => {
    expect(deleteEvidence(ledger, "unrelated", T).awards).toEqual(ledger.awards);
  });
});

describe("reset (P6-04-13)", () => {
  it("explains that derived evidence comes back from progress", () => {
    expect(RESET_EXPLANATION).toMatch(/will appear again/);
    expect(RESET_EXPLANATION).toMatch(/Marshal's Log/);
  });
});
