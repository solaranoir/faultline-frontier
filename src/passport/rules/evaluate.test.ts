import { describe, expect, it } from "vitest";

import {
  competencyDefinitions,
  LEVELS,
  qualificationDefinitions,
  sealDefinitions,
  stampDefinitions,
  type CompetencyDefinition,
  type EvidenceRule,
  type Rule,
} from "../definitions";
import { canonicalId, dedupe } from "../evidence/identity";
import { cumulativeLevel, evaluatePassport, evaluateRule, evidenceContext, type Evaluation, type Status } from "./evaluate";
import { challenge, index, labRun, lesson, quiz, record, shuffled } from "./testing";

/**
 * The evaluator (issue 118) against the kit's evaluation contract and its
 * acceptance criteria: truth tables, no vacuous awards, untrusted evidence
 * never counts, and order or duplicates never change a result.
 */

const leaf = (id: string, slug: string, extra: Partial<EvidenceRule> = {}): EvidenceRule => ({
  type: "evidence",
  id,
  match: "lesson-completed",
  items: [slug],
  atLeast: 1,
  distinct: "item",
  ...extra,
});

const run = (rule: Rule, records = [lesson("yes")]) => evaluateRule(rule, evidenceContext(records));

/** Children whose status is fixed: "yes" is completed, "no" is a known failure, "unknown" has no evidence. */
const child = (status: "satisfied" | "unsatisfied" | "insufficient-evidence" | "not-applicable", n: number): Rule => {
  switch (status) {
    case "satisfied":
      return leaf(`s${n}`, "yes");
    case "unsatisfied":
      return { type: "evidence", id: `u${n}`, match: "challenge-accepted", items: ["failed"], atLeast: 1, distinct: "item" };
    case "insufficient-evidence":
      return leaf(`i${n}`, "unknown");
    case "not-applicable":
      return { ...leaf(`x${n}`, "yes"), applicable: false };
  }
};

const failedChallenge = challenge("failed", false);

describe("group rules: truth tables (P6-05-04)", () => {
  const S = "satisfied" as const;
  const U = "unsatisfied" as const;
  const I = "insufficient-evidence" as const;
  const X = "not-applicable" as const;
  const cases: [Rule["type"], Status[], Status, number?][] = [
    ["all", [S, S], S],
    ["all", [S, U], U],
    ["all", [S, I], I],
    ["all", [U, I], U],
    ["all", [S, X], S],
    ["all", [X, X], X],
    ["any", [U, S], S],
    ["any", [U, U], U],
    ["any", [U, I], I],
    ["any", [U, X], U],
    ["any", [X], X],
    ["at-least", [S, S, U], S, 2],
    ["at-least", [S, I, U], I, 2],
    ["at-least", [S, U, U], U, 2],
    // Excluded children keep at-least's count: two of the three, with one excluded, needs both others.
    ["at-least", [S, X, U], U, 2],
    ["at-least", [S, X, S], S, 2],
    ["at-least", [X, X, X], X, 1],
  ];

  it.each(cases)("%s of %j is %s", (type, statuses, expected, count) => {
    const children = statuses.map((status, n) => child(status as never, n));
    const rule = (type === "at-least" ? { type, id: "g", count: count!, children, reuseEvidence: true } : { type, id: "g", children, reuseEvidence: true }) as Rule;
    expect(run(rule, [lesson("yes"), failedChallenge]).status).toBe(expected);
  });

  it("never satisfies a group with no applicable children: no vacuous award", () => {
    const evaluation = run({ type: "all", id: "g", children: [child("not-applicable", 1)] });
    expect(evaluation).toMatchObject({ status: "not-applicable", reason: "no-applicable-children", evidenceIds: [] });
  });

  it("cites only the evidence of satisfied children, and none when the group fails", () => {
    const rule: Rule = { type: "any", id: "g", children: [leaf("a", "yes"), leaf("b", "unknown")] };
    expect(run(rule).evidenceIds).toEqual([canonicalId({ kind: "lesson", id: "yes" })]);
    expect(run({ type: "all", id: "g", children: [leaf("a", "yes"), leaf("b", "unknown")] }).evidenceIds).toEqual([]);
  });
});

describe("evidence predicates (P6-05-03)", () => {
  it("count distinct items, and say which are missing", () => {
    const rule = leaf("r", "a", { match: "item-correct", items: ["s/quiz/q1", "s/quiz/q2", "s/quiz/q3"], atLeast: 2 });
    expect(run(rule, [quiz("s", { q1: "passed" })])).toMatchObject({ status: "insufficient-evidence", counted: 1, missing: ["s/quiz/q2", "s/quiz/q3"] });
    expect(run(rule, [quiz("s", { q1: "passed", q2: "failed", q3: "failed" })]).status).toBe("unsatisfied");
    expect(run(rule, [quiz("s", { q1: "passed", q2: "failed" }), quiz("s", { q2: "passed" }, { attempt: "q2" })]).status).toBe("satisfied");
  });

  it("never count the same item twice, however many attempts show it", () => {
    const rule = leaf("r", "a", { match: "item-correct", items: ["s/quiz/q1", "s/quiz/q2"], atLeast: 2 });
    const attempts = ["a1", "a2", "a3"].map((attempt) => quiz("s", { q1: "passed" }, { attempt }));
    expect(run(rule, attempts)).toMatchObject({ status: "insufficient-evidence", counted: 1, evidenceIds: [attempts[0].id] });
  });

  it("count activities once each when asked to", () => {
    const rule = leaf("r", "a", { match: "item-correct", items: ["s/quiz/q1", "s/quiz/q2", "t/quiz/q1"], atLeast: 2, distinct: "activity" });
    expect(run(rule, [quiz("s", { q1: "passed", q2: "passed" })])).toMatchObject({ status: "insufficient-evidence", counted: 1, missing: ["t/quiz"] });
    expect(run(rule, [quiz("s", { q1: "passed" }), quiz("t", { q1: "passed" })]).status).toBe("satisfied");
    // An activity fails only when every item in it failed.
    expect(run(rule, [quiz("s", { q1: "failed" }), quiz("t", { q1: "passed" })]).status).toBe("insufficient-evidence");
    expect(run(rule, [quiz("s", { q1: "failed", q2: "failed" }), quiz("t", { q1: "passed" })]).status).toBe("unsatisfied");
  });

  it("read challenge tests, lab goals and expedition tests by item kind", () => {
    const rule = (item: string) => leaf("r", "a", { match: "item-correct", items: [item] });
    expect(run(rule("s/test/t1"), [challenge("s", false, { t1: "passed" })]).status).toBe("satisfied");
    expect(run(rule("s/goal/a"), [labRun("s", { goals: { a: "met" } })]).status).toBe("satisfied");
    expect(run(rule("s/goal/a"), [labRun("s", { goals: { a: "not-met" } })]).status).toBe("unsatisfied");
    expect(run(rule("s/goal/a"), [labRun("s", { goals: { a: "no-data" } })]).status).toBe("insufficient-evidence");
    const expedition = record("expedition-run", "land", { kind: "assessment", passed: true, items: { t: "passed" } }, { version: "v", attempt: "e" });
    expect(run(rule("land/expedition/t"), [expedition]).status).toBe("satisfied");
  });

  it("need every goal met in one completed run for lab-run-all-goals", () => {
    const rule = leaf("r", "s", { match: "lab-run-all-goals" });
    expect(run(rule, [labRun("s")]).status).toBe("satisfied");
    expect(run(rule, [labRun("s", { goals: { a: "met", b: "not-met" } })]).status).toBe("unsatisfied");
    expect(run(rule, [labRun("s", { goals: {} })]).status).toBe("unsatisfied");
  });

  it("need the runner to have accepted the challenge for challenge-accepted", () => {
    const rule = leaf("r", "s", { match: "challenge-accepted" });
    expect(run(rule, [challenge("s", true)]).status).toBe("satisfied");
    expect(run(rule, [challenge("s", false)]).status).toBe("unsatisfied");
    expect(run(rule, []).status).toBe("insufficient-evidence");
  });

  it("need a quiz attempt that reached the pass mark for quiz-passed", () => {
    const rule = leaf("r", "s", { match: "quiz-passed" });
    expect(run(rule, [quiz("s", {})]).status).toBe("satisfied");
    const failed = record("quiz", "s", { kind: "assessment", passed: false, score: 0.2 }, { attempt: "q1" });
    expect(run(rule, [failed]).status).toBe("unsatisfied");
    expect(run(rule, [failed, quiz("s", {}, { attempt: "q2" })]).status).toBe("satisfied");
    expect(run(rule, []).status).toBe("insufficient-evidence");
  });

  it("read assertion outcomes, with inconclusive and older runs as unknown", () => {
    const rule = leaf("r", "s/held", { match: "lab-assertions-held" });
    expect(run(rule, [labRun("s", { assertions: { held: "passed" } })]).status).toBe("satisfied");
    expect(run(rule, [labRun("s", { assertions: { held: "failed" } })]).status).toBe("unsatisfied");
    expect(run(rule, [labRun("s", { assertions: { held: "inconclusive" } })]).status).toBe("insufficient-evidence");
    expect(run(rule, [labRun("s", { assertions: { held: "not-evaluated" } })]).status).toBe("insufficient-evidence");
    expect(run(rule, [labRun("s")]).status).toBe("insufficient-evidence");
  });
});

describe("comparison criteria (P6-05-07)", () => {
  const before = labRun("s", { goals: { a: "not-met" } }, { attempt: "r1" });
  const after = labRun("s", {}, { attempt: "r2" });
  const comparison = record("lab-comparison", "s", { kind: "comparison", labId: "s-lab", before: before.id, after: after.id }, { version: "model@1", attempt: "r1+r2" });
  const rule = leaf("r", "s", { match: "controlled-comparison" });

  it("count a derived comparison whose runs are both still trusted evidence", () => {
    expect(run(rule, [before, after, comparison])).toMatchObject({ status: "satisfied", evidenceIds: [comparison.id] });
  });

  it("don't count one whose runs were deleted or are no longer trusted", () => {
    expect(run(rule, [after, comparison]).status).toBe("insufficient-evidence");
    expect(run(rule, [{ ...before, integrity: "unavailable" }, after, comparison]).status).toBe("insufficient-evidence");
  });
});

describe("evidence that can never award", () => {
  const rule = leaf("r", "s", { match: "lab-run-all-goals", version: "model@1" });
  const cases: [string, ReturnType<typeof labRun>[]][] = [
    ["imported", [labRun("s", {}, { origin: "imported", integrity: "unverified" })]],
    ["self-reported", [labRun("s", {}, { verification: "self-report" })]],
    ["a reflection", [labRun("s", {}, { origin: "reflection" })]],
    ["from the wrong version", [labRun("s", {}, { version: "model@2" })]],
    ["from a run that ran out of budget", [labRun("s", { termination: "budget-exhausted" })]],
    ["from a run that errored", [labRun("s", { termination: "error" })]],
    ["from a source the content no longer has", [labRun("s", {}, { integrity: "unavailable" })]],
    ["invalidated", [labRun("s", {}, { integrity: "invalidated" })]],
  ];

  it.each(cases)("%s evidence", (_, records) => {
    expect(run(rule, records).status).toBe("insufficient-evidence");
  });

  it("an optional warm-up challenge", () => {
    expect(run(leaf("r", "s", { match: "challenge-accepted" }), [challenge("s", true, {}, { warmUp: true })]).status).toBe("insufficient-evidence");
  });

  it("an inconclusive assertion", () => {
    expect(run(leaf("r", "s/a", { match: "lab-assertions-held" }), [labRun("s", { assertions: { a: "inconclusive" } })]).status).toBe("insufficient-evidence");
  });

  it("conflicting evidence, which the index quarantines", () => {
    const a = labRun("s");
    const conflicting = { ...a, outcome: { ...a.outcome, seed: 2 } } as typeof a;
    // Two records with the same identity and different content: dedupe sets both aside.
    const { records, quarantined } = dedupe([a, conflicting]);
    expect(records).toEqual([]);
    const qualification = { id: "Q", version: 1, status: "draft" as const, title: "Q", requirement: rule, draftReasons: [] };
    const result = evaluatePassport({ competencies: [], qualifications: [qualification] }, index(records, { quarantined }));
    expect(result.status === "known" && result.qualifications.Q.evaluation.status).toBe("insufficient-evidence");
  });

  it("a missing source, and an unreadable index (unknown is not empty)", () => {
    expect(run(rule, []).status).toBe("insufficient-evidence");
    expect(evaluatePassport({ competencies: [], qualifications: [] }, { status: "unknown" })).toEqual({ status: "unknown" });
  });

  it("an unavailable requirement", () => {
    expect(run({ type: "unavailable", id: "u", reason: "no content yet" })).toMatchObject({ status: "insufficient-evidence", reason: "unavailable", detail: "no content yet" });
  });

  it("an older pass hidden by truncation turns known failures into unknowns", () => {
    const failing = [challenge("s", false)];
    const accepted = leaf("r", "s", { match: "challenge-accepted" });
    expect(evaluateRule(accepted, evidenceContext(failing)).status).toBe("unsatisfied");
    expect(evaluateRule(accepted, evidenceContext(failing, true)).status).toBe("insufficient-evidence");
  });
});

describe("competencies and cumulative levels (P6-05-05, -06)", () => {
  const competency = (id: string, levels: Partial<Record<(typeof LEVELS)[number], Rule>>): CompetencyDefinition => ({
    id: id as CompetencyDefinition["id"],
    version: 1,
    status: "draft",
    title: id,
    domain: "d",
    levels: Object.fromEntries(LEVELS.map((level) => [level, levels[level] ?? leaf(`${id}/${level}`, `${id}-${level}`)])) as CompetencyDefinition["levels"],
  });

  it("hold the highest consecutively satisfied level, and still evaluate the ones above", () => {
    const definition = competency("C-BR-01", {});
    const result = evaluatePassport(
      { competencies: [definition], qualifications: [] },
      index([lesson("C-BR-01-introduced"), lesson("C-BR-01-applied"), lesson("C-BR-01-demonstrated")]),
    );
    if (result.status !== "known") throw new Error(result.status);
    expect(result.competencies["C-BR-01"].level).toBe("introduced");
    expect(result.competencies["C-BR-01"].levels.applied.status).toBe("satisfied");
  });

  it("evaluate a competency reference as that level or above, in dependency order", () => {
    const base = competency("C-BR-01", {});
    const dependent = competency("C-BR-02", { introduced: { type: "competency", id: "ref", competency: "C-BR-01", level: "assessed" } });
    const evidence = [lesson("C-BR-01-introduced"), lesson("C-BR-01-assessed")];
    // Listed dependent-first: the validator orders them.
    const result = evaluatePassport({ competencies: [dependent, base], qualifications: [] }, index(evidence));
    if (result.status !== "known") throw new Error(result.status);
    expect(result.competencies["C-BR-02"].levels.introduced).toMatchObject({
      status: "satisfied",
      competency: { id: "C-BR-01", held: "assessed", required: "assessed" },
    });
    const short = evaluatePassport({ competencies: [dependent, base], qualifications: [] }, index([lesson("C-BR-01-introduced")]));
    expect(short.status === "known" && short.competencies["C-BR-02"].levels.introduced.status).toBe("insufficient-evidence");
  });

  it("refuse to evaluate a cyclic or invalid registry", () => {
    const a = competency("C-BR-01", { introduced: { type: "competency", id: "a", competency: "C-BR-02", level: "introduced" } });
    const b = competency("C-BR-02", { introduced: { type: "competency", id: "b", competency: "C-BR-01", level: "introduced" } });
    const result = evaluatePassport({ competencies: [a, b], qualifications: [] }, index([]));
    expect(result.status).toBe("invalid");
  });

  it("cumulativeLevel stops at the first level not satisfied", () => {
    const at = (status: Status): Evaluation => ({ id: "x", type: "evidence", status, reason: "evidence-met", evidenceIds: [] });
    expect(cumulativeLevel({ introduced: at("satisfied"), assessed: at("not-applicable"), applied: at("satisfied"), demonstrated: at("satisfied") })).toBe("introduced");
    expect(cumulativeLevel({ introduced: at("insufficient-evidence"), assessed: at("satisfied"), applied: at("satisfied"), demonstrated: at("satisfied") })).toBeNull();
  });
});

describe("determinism: property tests", () => {
  const registry = { competencies: competencyDefinitions, qualifications: qualificationDefinitions, stamps: stampDefinitions, seals: sealDefinitions };
  // A broad slice of real evidence: every lesson completed, every listed item shown once, passed or failed.
  const evidence = (() => {
    const records = [];
    const items = new Map<string, Record<string, "passed" | "failed">>();
    let flip = false;
    for (const definition of competencyDefinitions) {
      for (const level of LEVELS) {
        const stack: Rule[] = [definition.levels[level]];
        while (stack.length) {
          const rule = stack.pop()!;
          if (rule.type === "all" || rule.type === "any" || rule.type === "at-least") stack.push(...rule.children);
          if (rule.type !== "evidence") continue;
          for (const item of rule.items) {
            if (rule.match === "lesson-completed") records.push(lesson(item));
            if (rule.match === "item-correct") {
              const [slug, kind, ...rest] = item.split("/");
              const key = `${slug}/${kind}`;
              flip = !flip;
              items.set(key, { ...items.get(key), [rest.join("/")]: flip ? "passed" : "failed" });
            }
          }
        }
      }
    }
    for (const [key, outcomes] of items) {
      const [slug, kind] = key.split("/");
      if (kind === "quiz") records.push(quiz(slug, outcomes));
      if (kind === "test") records.push(challenge(slug, true, outcomes));
      if (kind === "goal") records.push(labRun(slug, { goals: Object.fromEntries(Object.entries(outcomes).map(([id, o]) => [id, o === "passed" ? "met" : "not-met"])) }));
      if (kind === "expedition") records.push(record("expedition-run", slug, { kind: "assessment", passed: true, items: outcomes }, { version: "v", attempt: "e" }));
    }
    return [...new Map(records.map((each) => [each.id, each])).values()];
  })();

  const baseline = JSON.stringify(evaluatePassport(registry, index(evidence)));

  it("has evidence that exercises every outcome", () => {
    const result = evaluatePassport(registry, index(evidence));
    if (result.status !== "known") throw new Error(result.status);
    const levels = new Set(Object.values(result.competencies).map((each) => each.level));
    expect(levels.size).toBeGreaterThan(1);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])("gives the same result in any order (seed %i)", (seed) => {
    expect(JSON.stringify(evaluatePassport(registry, index(shuffled(evidence, seed))))).toBe(baseline);
  });

  it.each([11, 12, 13])("gives the same result with duplicate records (seed %i)", (seed) => {
    const doubled = shuffled([...evidence, ...shuffled(evidence, seed).slice(0, evidence.length / 2)], seed);
    expect(JSON.stringify(evaluatePassport(registry, index(doubled)))).toBe(baseline);
  });
});

describe("stamps and seals (issue 91)", () => {
  const registry = { competencies: competencyDefinitions, qualifications: qualificationDefinitions, stamps: stampDefinitions, seals: sealDefinitions };

  it("evaluates every stamp and seal, with nothing shown as insufficient evidence", () => {
    const result = evaluatePassport(registry, index([]));
    if (result.status !== "known") throw new Error(result.status);
    expect(Object.keys(result.stamps)).toHaveLength(6);
    expect(Object.keys(result.seals)).toHaveLength(5);
    for (const each of [...Object.values(result.stamps), ...Object.values(result.seals)]) expect(each.evaluation.status, each.id).toBe("insufficient-evidence");
  });

  it("satisfies a seal when every required lesson is completed and its quiz passed", () => {
    const seal = sealDefinitions.find((s) => s.id === "seal-surviving-the-cascade")!;
    const lessons = ["circuit-breaker-recovery", "graceful-degradation", "retries-and-shutdown", "green-dashboard"];
    const all = lessons.flatMap((slug) => [lesson(slug), quiz(slug, {})]);
    const result = evaluatePassport({ ...registry, seals: [seal] }, index(all));
    expect(result.status === "known" && result.seals[seal.id].evaluation.status).toBe("satisfied");
    const missing = evaluatePassport({ ...registry, seals: [seal] }, index(all.slice(1)));
    expect(missing.status === "known" && missing.seals[seal.id].evaluation.children![0]).toMatchObject({
      status: "insufficient-evidence",
      missing: ["circuit-breaker-recovery"],
    });
  });
});

describe("the kit's smoke checks (phase6/starter/smoke.ts)", () => {
  const e = lesson("lesson-circuit-breaker", { version: undefined });
  const r = leaf("r", "lesson-circuit-breaker");

  it("passes them all", () => {
    expect(run(r, [e]).status).toBe("satisfied");
    expect(run(r, []).status).toBe("insufficient-evidence");
    expect(run(r, [{ ...e, origin: "imported" }]).status).toBe("insufficient-evidence");
    // The same attempt under another record id still counts once.
    expect(run({ ...r, items: ["lesson-circuit-breaker", "other"], atLeast: 2 }, [e, { ...e, id: "e2" }]).status).toBe("insufficient-evidence");
    expect(run({ type: "all", id: "g", children: [{ ...r, applicable: false }] }, [e]).status).toBe("not-applicable");
    expect(JSON.stringify(run(r, [e, { ...e, id: "e2" }]))).toBe(JSON.stringify(run(r, [{ ...e, id: "e2" }, e])));
  });
});
