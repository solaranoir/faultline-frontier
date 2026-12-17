import { describe, expect, it } from "vitest";

import {
  competencyDefinitions,
  LEVELS,
  qualificationDefinitions,
  sealDefinitions,
  stampDefinitions,
  type CompetencyDefinition,
  type QualificationDefinition,
  type Rule,
} from "../definitions";
import { canonicalId } from "../evidence/identity";
import { AwardSchema, deleteEvidence, emptyLedger, LedgerSchema, type Ledger } from "../persistence/ledger";
import { createLedgerRepository, LEDGER_BUDGET_BYTES, type LedgerRepository } from "../persistence/repository";
import { applyAwards, awardStanding, eligibleAwards, issueAwards } from "./awards";
import { evaluatePassport } from "./evaluate";
import type { Registry } from "./validate";
import { AT, index, lesson } from "./testing";

/** Award records (issue 118; P6-05-10 to -12). */

const leaf = (id: string, slug: string): Rule => ({ type: "evidence", id, match: "lesson-completed", items: [slug], atLeast: 1, distinct: "item" });

const competency = (status: CompetencyDefinition["status"], version = 1): CompetencyDefinition => ({
  id: "C-BR-01",
  version,
  status,
  title: "Breakers",
  domain: "breaker-ridge",
  levels: Object.fromEntries(LEVELS.map((level) => [level, leaf(`C/${level}`, `c-${level}`)])) as CompetencyDefinition["levels"],
});

const qualification = (status: QualificationDefinition["status"], version = 1): QualificationDefinition => ({
  id: "Q-BR-001",
  version,
  status,
  title: "Resilience",
  requirement: {
    type: "all",
    id: "Q",
    children: [{ type: "competency", id: "Q/c", competency: "C-BR-01", level: "assessed" }, leaf("Q/lab", "q-lab")],
  },
  draftReasons: [],
});

const evidence = [lesson("c-introduced"), lesson("c-assessed"), lesson("q-lab")];

async function candidates(registry: Registry, records = evidence) {
  return eligibleAwards(registry, evaluatePassport(registry, index(records)), AT, async () => "a".repeat(64));
}

/** A Storage double shared between "tabs". */
class SharedStorage implements Storage {
  data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  key(index: number) {
    return [...this.data.keys()][index] ?? null;
  }
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  clear() {
    this.data.clear();
  }
}

const tab = (storage: Storage) => createLedgerRepository({ storage });

describe("eligibility (P6-05-10)", () => {
  it("awards a published competency once per level held, and a published qualification with a satisfied root", async () => {
    const awards = await candidates({ competencies: [competency("published")], qualifications: [qualification("published")] });
    expect(awards.map((award) => [award.kind, award.definitionId, award.level])).toEqual([
      ["competency", "C-BR-01", "introduced"],
      ["competency", "C-BR-01", "assessed"],
      ["qualification", "Q-BR-001", undefined],
    ]);
    const [, , q] = awards;
    expect(q).toMatchObject({
      version: 1,
      digest: "a".repeat(64),
      recordedAt: AT,
      origin: "native",
      evidenceIds: [canonicalId({ kind: "lesson", id: "q-lab" })],
      snapshot: { rules: { Q: "satisfied", "Q/c": "satisfied", "Q/lab": "satisfied" }, relies: ["C-BR-01@1/assessed", "C-BR-01@1/introduced"] },
    });
  });

  it("awards nothing for drafts, definitions in review, or retired ones", async () => {
    for (const status of ["draft", "review", "retired"] as const) {
      expect(await candidates({ competencies: [competency(status)], qualifications: [qualification(status)] }), status).toEqual([]);
    }
  });

  it("doesn't award a published qualification that relies on an unpublished competency", async () => {
    expect(await candidates({ competencies: [competency("draft")], qualifications: [qualification("published")] })).toEqual([]);
  });

  it("awards nothing short of a satisfied root, or when evidence is unknown", async () => {
    const registry = { competencies: [competency("published")], qualifications: [qualification("published")] };
    const short = await candidates(registry, [lesson("c-introduced"), lesson("c-assessed")]);
    expect(short.map((award) => award.kind)).toEqual(["competency", "competency"]);
    expect(await eligibleAwards(registry, evaluatePassport(registry, { status: "unknown" }), AT)).toEqual([]);
  });

  it("records the real SHA-256 digest by default", async () => {
    const registry = { competencies: [competency("published")], qualifications: [] };
    const [award] = await eligibleAwards(registry, evaluatePassport(registry, index(evidence)), AT);
    expect(award.digest).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe("issuance (P6-05-11)", () => {
  const registry = { competencies: [competency("published")], qualifications: [qualification("published")] };

  it("is idempotent: issuing twice records each award once", async () => {
    const awards = await candidates(registry);
    const once = applyAwards(emptyLedger(), awards);
    expect(applyAwards(once, awards)).toBe(once);
    const repository = tab(new SharedStorage());
    expect(issueAwards(repository, awards)).toMatchObject({ ok: true, issued: ["C-BR-01@1/introduced", "C-BR-01@1/assessed", "Q-BR-001@1"] });
    expect(issueAwards(repository, awards)).toMatchObject({ ok: true, issued: [] });
    expect(repository.read().awards).toHaveLength(3);
  });

  it("is idempotent across tabs: a tab that read before another committed retries, and records nothing twice", async () => {
    const awards = await candidates(registry);
    const storage = new SharedStorage();
    const first = tab(storage);
    const second = tab(storage);
    const stale = second.read();
    // The second tab read before the first committed: its first commit is refused as stale.
    let reads = 0;
    const racing: LedgerRepository = { ...second, read: () => (reads++ === 0 ? stale : second.read()) };
    expect(issueAwards(first, awards).ok).toBe(true);
    expect(issueAwards(racing, awards)).toMatchObject({ ok: true, issued: [] });
    const stored = LedgerSchema.parse(JSON.parse(storage.data.values().next().value!));
    expect(stored.awards.map((award) => award.id)).toEqual(["C-BR-01@1/introduced", "C-BR-01@1/assessed", "Q-BR-001@1"]);
  });

  it("reports a ledger it may not write, and changes nothing", async () => {
    const storage = new SharedStorage();
    storage.setItem("faultline-frontier:passport:v1", JSON.stringify({ ...emptyLedger(), schemaVersion: 99 }));
    const result = issueAwards(tab(storage), await candidates(registry));
    expect(result).toMatchObject({ ok: false, reason: "read-only" });
  });

  it("keeps v1 awards when v2 is published, and keeps awards when evidence later disappears", async () => {
    const v1 = applyAwards(emptyLedger(), await candidates(registry));
    const v2Registry = { competencies: [competency("published")], qualifications: [qualification("retired"), qualification("published", 2)] };
    const both = applyAwards(v1, await candidates(v2Registry));
    expect(both.awards.map((award) => award.id)).toEqual(["C-BR-01@1/introduced", "C-BR-01@1/assessed", "Q-BR-001@1", "Q-BR-001@2"]);
    // No evidence at all now: current eligibility is gone, the history stays.
    expect(applyAwards(both, await candidates(v2Registry, []))).toBe(both);
  });

  it("never expires: an award has no expiry, and the schema refuses one (issue 121)", async () => {
    const [award] = applyAwards(emptyLedger(), await candidates(registry)).awards;
    expect(Object.keys(award).some((key) => /expir|valid|until/i.test(key))).toBe(false);
    expect(AwardSchema.safeParse({ ...award, expiresAt: "2030-01-01T00:00:00.000Z" }).success).toBe(false);
  });
});

describe("stamps and seals (issue 91)", () => {
  it("awards a published stamp that relies on published competencies, as kind stamp", async () => {
    const stamp = {
      id: "stamp-breaker-ridge",
      version: 1,
      status: "published" as const,
      title: "Breaker Ridge",
      territory: "breaker-ridge" as const,
      requirement: { type: "all" as const, id: "stamp", children: [{ type: "competency" as const, id: "stamp/c", competency: "C-BR-01" as const, level: "assessed" as const }] },
      draftReasons: [],
    };
    const registry = { competencies: [competency("published")], qualifications: [], stamps: [stamp] };
    const awards = await candidates(registry);
    expect(awards.at(-1)).toMatchObject({ kind: "stamp", definitionId: "stamp-breaker-ridge", snapshot: { relies: ["C-BR-01@1/assessed", "C-BR-01@1/introduced"] } });
    expect(LedgerSchema.safeParse(applyAwards(emptyLedger(), awards)).success).toBe(true);
    expect(await candidates({ ...registry, stamps: [{ ...stamp, status: "draft" }] })).toHaveLength(2);
  });
});

describe("affected awards (P6-05-12)", () => {
  const registry = { competencies: [competency("published")], qualifications: [qualification("published")] };
  const lab = canonicalId({ kind: "lesson", id: "q-lab" });
  const assessed = canonicalId({ kind: "lesson", id: "c-assessed" });

  it("marks an award affected when evidence it cites is deleted, and what relied on it", async () => {
    const ledger = applyAwards(emptyLedger(), await candidates(registry));
    const known = index(evidence);
    expect(ledger.awards.map((award) => awardStanding(award, ledger, known))).toEqual(["recorded", "recorded", "recorded"]);
    const deleted = deleteEvidence(ledger, assessed, AT);
    expect(deleted.awards.map((award) => [award.id, award.affected])).toEqual([
      ["C-BR-01@1/introduced", false],
      ["C-BR-01@1/assessed", true],
      ["Q-BR-001@1", true],
    ]);
  });

  it("reports an award affected when evidence it cites is now in conflict, but not when it is merely gone", async () => {
    const ledger = applyAwards(emptyLedger(), await candidates(registry));
    const q = ledger.awards[2];
    const conflict = index([], { quarantined: [{ id: lab, candidates: [] }] });
    expect(awardStanding(q, ledger, conflict)).toBe("affected");
    expect(awardStanding(q, ledger, index([]))).toBe("recorded");
    expect(awardStanding(q, ledger, { status: "unknown" })).toBe("recorded");
  });
});

describe("the ledger budget", () => {
  it("holds every shipped definition awarded at every level, citing every item it lists", () => {
    // A worst case: everything published and earned, each item cited by a long attempt id.
    const id = (item: string) => canonicalId({ kind: "quiz", id: item.split("/")[0], attempt: `00000000-0000-4000-8000-${item.length.toString().padStart(12, "0")}${item}` });
    const items = (rule: Rule): string[] =>
      rule.type === "evidence" ? rule.items.map(id) : rule.type === "all" || rule.type === "any" || rule.type === "at-least" ? rule.children.flatMap(items) : [];
    const rules = (rule: Rule, into: Record<string, "satisfied"> = {}): Record<string, "satisfied"> => {
      into[rule.id] = "satisfied";
      if (rule.type === "all" || rule.type === "any" || rule.type === "at-least") rule.children.forEach((child) => rules(child, into));
      return into;
    };
    const base = { version: 1, digest: "a".repeat(64), recordedAt: AT, origin: "native" as const };
    let ledger: Ledger = emptyLedger();
    for (const definition of competencyDefinitions) {
      for (const level of LEVELS) {
        const rule = definition.levels[level];
        ledger = applyAwards(ledger, [{ ...base, kind: "competency", definitionId: definition.id, level, evidenceIds: [...new Set(items(rule))], snapshot: { rules: rules(rule), relies: [] } }]);
      }
    }
    for (const definition of [...stampDefinitions, ...sealDefinitions]) {
      const kind = "territory" in definition ? ("stamp" as const) : ("seal" as const);
      ledger = applyAwards(ledger, [{ ...base, kind, definitionId: definition.id, evidenceIds: [...new Set(items(definition.requirement))], snapshot: { rules: rules(definition.requirement), relies: [] } }]);
    }
    for (const definition of qualificationDefinitions) {
      const relies = LEVELS.slice(0, 3).flatMap((level) => competencyDefinitions.map((c) => `${c.id}@1/${level}`)).slice(0, 18);
      ledger = applyAwards(ledger, [{ ...base, kind: "qualification", definitionId: definition.id, evidenceIds: [...new Set(items(definition.requirement))], snapshot: { rules: rules(definition.requirement), relies } }]);
    }
    expect(LedgerSchema.safeParse(ledger).success).toBe(true);
    const bytes = new TextEncoder().encode(JSON.stringify(ledger)).length;
    expect(bytes).toBeLessThan(LEDGER_BUDGET_BYTES);
  });
});
