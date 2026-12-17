import { describe, expect, it } from "vitest";

import type { ConceptId } from "../../content/concepts";
import { competencyDefinitions, qualificationDefinitions, sealDefinitions, stampDefinitions, type CompetencyDefinition, type EvidenceRule, type Rule } from "../definitions";
import { evaluatePassport, type Registry } from "../rules";
import { index, lesson, quiz, record, shuffled } from "../rules/testing";
import { nextExpedition } from "./next-expedition";
import { compareCandidates, evidenceGaps, rankCandidates, rankDestinations, type Activity, type Candidate, type ResolveDestination } from "./recommend";
import { destinationLink, resolveDestination } from "./resolve";

/**
 * Evidence-gap recommendations (issue 120) against the kit's acceptance
 * criteria: deterministic on shuffled input, unavailable activities
 * excluded, a reason for every suggestion, and the Trail Guide fallback.
 */

const leaf = (id: string, items: string[], extra: Partial<EvidenceRule> = {}): EvidenceRule => ({
  type: "evidence",
  id,
  match: "lesson-completed",
  items,
  atLeast: items.length,
  distinct: "item",
  ...extra,
});

const C1 = "c1" as ConceptId;
const competency: CompetencyDefinition = {
  id: C1,
  version: 1,
  status: "draft",
  title: "Competency one",
  domain: "test",
  levels: {
    introduced: leaf("c1-introduced", ["a"]),
    assessed: leaf("c1-assessed", ["a"], { match: "quiz-passed" }),
    applied: { type: "unavailable", id: "c1-applied", reason: "No lab yet" },
    demonstrated: { type: "unavailable", id: "c1-demonstrated", reason: "No capstone yet" },
  },
};

const requirement = (id: string, children: Rule[]): Rule => ({ type: "all", id, children });

const registry: Registry = {
  competencies: [competency],
  seals: [
    {
      id: "seal-1",
      version: 1,
      status: "draft",
      title: "Seal one",
      route: "route-1",
      requirement: requirement("seal-1-root", [leaf("seal-1-lessons", ["a", "b"]), leaf("seal-1-quiz", ["b"], { match: "quiz-passed" })]),
      draftReasons: [],
    },
  ],
  stamps: [
    {
      id: "stamp-1",
      version: 1,
      status: "draft",
      title: "Stamp one",
      territory: "breaker-ridge",
      requirement: requirement("stamp-1-root", [{ type: "competency", id: "stamp-1-c1", competency: C1, level: "assessed" }]),
      draftReasons: [],
    },
  ],
  qualifications: [
    {
      id: "qual-1",
      version: 1,
      status: "draft",
      title: "Qualification one",
      requirement: requirement("qual-1-root", [
        leaf("qual-1-expedition", ["camp/expedition/t1", "camp/expedition/t2"], { match: "item-correct", atLeast: 1 }),
        leaf("qual-1-gone", ["gone"]),
        { type: "unavailable", id: "qual-1-capstone", reason: "No capstone yet" },
      ]),
      draftReasons: [],
    },
  ],
};

/** Missions for every slug but "gone", one expedition, no labs. */
const resolve: ResolveDestination = (slug: string, activity: Activity) => {
  if (slug === "gone" || activity === "lab") return undefined;
  return activity === "expedition" ? `expedition:${slug}` : `mission:${slug}`;
};

const gaps = (records = [] as ReturnType<typeof lesson>[], isAvailable?: (id: string) => boolean) =>
  evidenceGaps({ registry, evaluation: evaluatePassport(registry, index(records)), resolve, isAvailable });

describe("evidence gaps (P6-08-01)", () => {
  it("maps every open evidence requirement to the destination that produces it", () => {
    const pairs = gaps().map((candidate) => [candidate.destinationId, candidate.requirementId, candidate.producesEvidence]);
    expect(pairs).toEqual([
      ["mission:a", "seal-1-lessons", true],
      ["mission:b", "seal-1-lessons", true],
      ["mission:b", "seal-1-quiz", true],
      ["mission:a", "c1-introduced", true],
      ["mission:a", "c1-assessed", true],
      ["expedition:camp", "qual-1-expedition", true],
      ["", "qual-1-gone", false],
      ["", "qual-1-capstone", false],
    ]);
  });

  it("says why: the credential, the competency level, what is missing and how much is needed", () => {
    const [first, , , introduced] = gaps();
    expect(first.reason).toMatchObject({ credential: { kind: "seal", id: "seal-1", title: "Seal one", draft: true }, match: "lesson-completed", activity: "lesson", missing: ["a"], counted: 0, required: 2 });
    expect(introduced.reason.competency).toEqual({ id: "c1", level: "introduced" });
    const expedition = gaps().find((candidate) => candidate.destinationId === "expedition:camp")!;
    expect(expedition.reason).toMatchObject({ activity: "expedition", missing: ["camp/expedition/t1", "camp/expedition/t2"], required: 1 });
  });

  it("leaves out what is already satisfied", () => {
    const done = gaps([lesson("a"), lesson("b"), quiz("b", {}), quiz("a", {})]);
    expect(done.map((candidate) => candidate.requirementId)).toEqual(["qual-1-expedition", "qual-1-gone", "qual-1-capstone"]);
  });

  it("gives nothing when progress is unknown", () => {
    expect(evidenceGaps({ registry, evaluation: { status: "unknown" }, resolve })).toEqual([]);
  });
});

describe("ranking (P6-08-02, -03)", () => {
  it("ranks seals, then stamps, then qualifications, in authored order", () => {
    expect(rankCandidates(gaps()).map((candidate) => `${candidate.priority}:${candidate.requirementId}`)).toEqual([
      "1:seal-1-lessons",
      "1:seal-1-lessons",
      "1:seal-1-quiz",
      "2:c1-introduced",
      "2:c1-assessed",
      "3:qual-1-expedition",
    ]);
  });

  it("excludes unavailable activities and destinations that produce no evidence", () => {
    const ranked = rankCandidates(gaps([], (id) => id !== "mission:a"));
    expect(ranked.map((candidate) => candidate.destinationId)).toEqual(["mission:b", "mission:b", "expedition:camp"]);
    expect(ranked.every((candidate) => candidate.available && candidate.producesEvidence)).toBe(true);
  });

  it("breaks ties by destination id, then requirement id", () => {
    const base = { priority: 1, authoredOrder: 0, available: true, producesEvidence: true, reason: gaps()[0].reason };
    const tied: Candidate[] = [
      { ...base, destinationId: "mission:b", requirementId: "r1" },
      { ...base, destinationId: "mission:a", requirementId: "r2" },
      { ...base, destinationId: "mission:a", requirementId: "r1" },
    ];
    expect([...tied].sort(compareCandidates).map((c) => `${c.destinationId} ${c.requirementId}`)).toEqual(["mission:a r1", "mission:a r2", "mission:b r1"]);
  });

  it("is the same on shuffled candidates and shuffled evidence", () => {
    const records = [lesson("a"), quiz("b", {}), record("lesson", "zzz", { kind: "completion" })];
    const expected = rankCandidates(gaps(records));
    for (let seed = 1; seed <= 25; seed++) {
      expect(rankCandidates(shuffled(gaps(records), seed))).toEqual(expected);
      expect(rankCandidates(gaps(shuffled(records, seed)))).toEqual(expected);
    }
  });

  it("lists each destination once, at its best rank, with every requirement it serves", () => {
    const suggestions = rankDestinations(gaps());
    expect(suggestions.map((s) => [s.destinationId, s.serves.map((c) => c.requirementId)])).toEqual([
      ["mission:a", ["seal-1-lessons", "c1-introduced", "c1-assessed"]],
      ["mission:b", ["seal-1-lessons", "seal-1-quiz"]],
      ["expedition:camp", ["qual-1-expedition"]],
    ]);
  });
});

describe("Next Expedition (P6-08-04)", () => {
  const trail = { rule: "start-here" as const, target: "mission:a", because: [] };

  it("suggests the best evidence gap, counting the other destinations", () => {
    const result = nextExpedition({ registry, evaluation: evaluatePassport(registry, index([])), resolve, fallback: () => trail });
    expect(result).toMatchObject({ kind: "evidence-gap", suggestion: { destinationId: "mission:a" }, others: 2 });
  });

  it("falls back to the Trail Guide when no gap can be acted on", () => {
    const result = nextExpedition({ registry, evaluation: evaluatePassport(registry, index([])), resolve: () => undefined, fallback: () => trail });
    expect(result).toEqual({ kind: "trail-guide", recommendation: trail });
    expect(nextExpedition({ registry, evaluation: evaluatePassport(registry, index([])), resolve: () => undefined, fallback: () => undefined })).toEqual({ kind: "none" });
  });

  it("suggests nothing when progress is unknown or the definitions are invalid", () => {
    expect(nextExpedition({ registry, evaluation: { status: "unknown" }, resolve, fallback: () => trail })).toEqual({ kind: "unknown" });
    expect(nextExpedition({ registry, evaluation: { status: "invalid", problems: [] }, resolve, fallback: () => trail })).toEqual({ kind: "unknown" });
  });
});

describe("the shipped definitions", () => {
  const real: Registry = { competencies: competencyDefinitions, qualifications: qualificationDefinitions, stamps: stampDefinitions, seals: sealDefinitions };

  it("map to shipped destinations with a title and a link", () => {
    const candidates = evidenceGaps({ registry: real, evaluation: evaluatePassport(real, index([])), resolve: resolveDestination });
    const ranked = rankDestinations(candidates);
    expect(ranked.length).toBeGreaterThan(0);
    for (const suggestion of ranked) expect(destinationLink(suggestion.destinationId), suggestion.destinationId).toBeDefined();
    // With nothing done, the first suggestion is a route seal's first lesson.
    expect(ranked[0].serves[0].reason.credential.kind).toBe("seal");
  });

  it("only ever leaves out requirements no shipped destination offers", () => {
    const candidates = evidenceGaps({ registry: real, evaluation: evaluatePassport(real, index([])), resolve: resolveDestination });
    const unresolved = candidates.filter((candidate) => !candidate.producesEvidence && candidate.reason.missing.length > 0);
    expect(unresolved.map((candidate) => candidate.reason.missing).flat()).toEqual([]);
  });
});
