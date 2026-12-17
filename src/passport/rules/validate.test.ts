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
import {
  CompetencyDefinitionSchema,
  MAX_DEFINITION_BYTES,
  parseCompetencyDefinition,
  parseQualificationDefinition,
  parseSealDefinition,
  parseStampDefinition,
  withinBounds,
} from "./schema";
import { MAX_RULE_DEPTH, MAX_RULE_NODES, validateRegistry, type ProblemCode } from "./validate";

/** Validation before evaluation (issue 118; P6-05-01, -02, -05). */

const evidence = (id: string, extra: Record<string, unknown> = {}): Rule =>
  ({ type: "evidence", id, match: "lesson-completed", items: ["a"], atLeast: 1, distinct: "item", ...extra }) as Rule;

const qualification = (requirement: Rule, extra: Partial<QualificationDefinition> = {}): QualificationDefinition => ({
  id: "Q",
  version: 1,
  status: "draft",
  title: "Q",
  requirement,
  draftReasons: [],
  ...extra,
});

const competency = (id: string, rule: (level: string) => Rule): CompetencyDefinition => ({
  id: id as CompetencyDefinition["id"],
  version: 1,
  status: "draft",
  title: id,
  domain: "d",
  levels: Object.fromEntries(LEVELS.map((level) => [level, rule(level)])) as CompetencyDefinition["levels"],
});

const codes = (qualifications: QualificationDefinition[], competencies: CompetencyDefinition[] = []): ProblemCode[] =>
  validateRegistry({ competencies, qualifications }).problems.map((problem) => problem.code);

/** A chain of `depth` nested all-groups. */
const nested = (depth: number): Rule => {
  let rule: Rule = evidence("leaf");
  for (let n = 1; n < depth; n++) rule = { type: "all", id: `g${n}`, children: [rule] };
  return rule;
};

describe("the shipped definitions", () => {
  it("validate cleanly, in dependency order", () => {
    const { problems, order } = validateRegistry({
      competencies: competencyDefinitions,
      qualifications: qualificationDefinitions,
      stamps: stampDefinitions,
      seals: sealDefinitions,
    });
    expect(problems).toEqual([]);
    expect(order).toHaveLength(24);
  });

  it("parse under the strict schemas", () => {
    for (const definition of competencyDefinitions) expect(parseCompetencyDefinition(definition), definition.id).toEqual({ ok: true, definition });
    for (const definition of qualificationDefinitions) expect(parseQualificationDefinition(definition), definition.id).toEqual({ ok: true, definition });
    for (const definition of stampDefinitions) expect(parseStampDefinition(definition), definition.id).toEqual({ ok: true, definition });
    for (const definition of sealDefinitions) expect(parseSealDefinition(definition), definition.id).toEqual({ ok: true, definition });
    expect(parseStampDefinition({ ...stampDefinitions[0], territory: "atlantis" }).ok).toBe(false);
  });
});

describe("bounds (P6-05-02)", () => {
  it("allow depth 12 and reject 13", () => {
    expect(codes([qualification(nested(MAX_RULE_DEPTH))])).toEqual([]);
    expect(codes([qualification(nested(MAX_RULE_DEPTH + 1))])).toContain("depth");
  });

  it("reject more than 500 nodes", () => {
    const children = Array.from({ length: MAX_RULE_NODES }, (_, n) => evidence(`e${n}`, { items: [`l${n}`] }));
    expect(codes([qualification({ type: "any", id: "g", children })])).toEqual(["nodes"]);
    expect(codes([qualification({ type: "any", id: "g", children: children.slice(1) })])).toEqual([]);
  });

  it("check size, depth and nodes before the recursive parse, without recursing", () => {
    let deep: Record<string, unknown> = { type: "evidence" };
    for (let n = 0; n < 100_000; n++) deep = { type: "all", id: `g${n}`, children: [deep] };
    expect(parseQualificationDefinition(qualification(deep as Rule)).ok).toBe(false);
    expect(withinBounds(qualification(nested(MAX_RULE_DEPTH + 1)))).toEqual({ ok: false, reason: "depth" });
    expect(withinBounds({ title: "x".repeat(MAX_DEFINITION_BYTES) })).toEqual({ ok: false, reason: "size" });
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(withinBounds(cyclic)).toEqual({ ok: false, reason: "shape" });
  });
});

describe("strict schemas (P6-05-01)", () => {
  const [first] = competencyDefinitions;

  it("reject unknown keys, unknown concepts and unsupported predicates", () => {
    expect(CompetencyDefinitionSchema.safeParse({ ...first, extra: 1 }).success).toBe(false);
    expect(CompetencyDefinitionSchema.safeParse({ ...first, id: "C-ZZ-99" }).success).toBe(false);
    const levels = { ...first.levels, introduced: { ...first.levels.introduced, match: "vibes" } };
    expect(CompetencyDefinitionSchema.safeParse({ ...first, levels }).success).toBe(false);
    expect(parseQualificationDefinition(qualification(evidence("e", { atLeast: 0 })))).toEqual({ ok: false, reason: "schema" });
  });
});

describe("structural checks (P6-05-04, -05)", () => {
  it.each<[string, Rule, ProblemCode]>([
    ["an empty group", { type: "all", id: "g", children: [] }, "empty-group"],
    ["an impossible at-least", { type: "at-least", id: "g", count: 3, children: [evidence("a"), evidence("b", { items: ["b"] })] }, "threshold"],
    ["a zero at-least", { type: "at-least", id: "g", count: 0, children: [evidence("a")] }, "threshold"],
    ["more items asked for than listed", evidence("e", { atLeast: 2 }), "threshold"],
    ["more activities asked for than listed", evidence("e", { match: "item-correct", items: ["s/quiz/a", "s/quiz/b"], atLeast: 2, distinct: "activity" }), "threshold"],
    ["no items", evidence("e", { items: [] }), "items"],
    ["a malformed item", evidence("e", { match: "item-correct", items: ["s/quiz"] }), "items"],
    ["an unknown item kind", evidence("e", { match: "item-correct", items: ["s/essay/a"] }), "items"],
    ["a version on an unversioned source", evidence("e", { version: "v1" }), "version"],
    ["an unexplained unavailable rule", { type: "unavailable", id: "u", reason: " " }, "unavailable"],
    ["a dangling competency", { type: "competency", id: "c", competency: "C-BR-01", level: "applied" }, "reference"],
    ["a duplicate rule id", { type: "all", id: "g", children: [evidence("e"), evidence("e", { items: ["b"] })] }, "duplicate-id"],
    ["reuse that isn't authored", { type: "all", id: "g", children: [evidence("a"), evidence("b")] }, "reuse"],
  ])("reject %s", (_, rule, code) => {
    expect(codes([qualification(rule)])).toContain(code);
  });

  it("allow reuse when it is authored", () => {
    expect(codes([qualification({ type: "all", id: "g", reuseEvidence: true, children: [evidence("a"), evidence("b")] })])).toEqual([]);
  });

  it("allow a version pin on lab matches", () => {
    expect(codes([qualification(evidence("e", { match: "lab-run-all-goals", version: "half-open-stampede@1" }))])).toEqual([]);
  });

  it("reject the same definition version twice", () => {
    expect(codes([qualification(evidence("e")), qualification(evidence("e"))])).toContain("duplicate-version");
  });

  it("allow two versions of a definition to share rule ids", () => {
    expect(codes([qualification(evidence("e")), qualification(evidence("e"), { version: 2 })])).toEqual([]);
  });

  it("reject competency cycles, including a competency that requires itself", () => {
    const ref = (target: string) => (level: string): Rule => ({ type: "competency", id: `${target}-${level}`, competency: target as "C-BR-01", level: "introduced" });
    const a = competency("C-BR-01", ref("C-BR-02"));
    const b = competency("C-BR-02", ref("C-BR-01"));
    expect(codes([], [a, b])).toContain("cycle");
    expect(codes([], [competency("C-BR-03", ref("C-BR-03"))])).toContain("cycle");
  });

  it("order competencies after the ones they depend on", () => {
    const base = competency("C-BR-01", (level) => evidence(`b-${level}`));
    const dependent = competency("C-BR-02", (level) => ({ type: "competency", id: `d-${level}`, competency: "C-BR-01", level: "introduced" }));
    expect(validateRegistry({ competencies: [dependent, base], qualifications: [] }).order).toEqual(["C-BR-01", "C-BR-02"]);
  });
});
