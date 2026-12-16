import { LEVELS, type CompetencyDefinition, type EvidenceRule, type Level, type Rule } from "../definitions/types";
import type { EvidenceIndex } from "../evidence";
import type { EvidenceRecord, SourceKind, Verification } from "../evidence/types";
import { currentDefinitions } from "./lifecycle";
import { activityOf, parseItem, validateRegistry, type ParsedItem, type Problem, type Registry, type RequirementDefinition } from "./validate";

/**
 * The qualification rules evaluator (7.6, issue 118; P6-05-03 to -08),
 * following the kit's evaluation contract (phase6/docs/REQUIREMENT-EVALUATOR.md).
 * Pure and deterministic: the same evidence, in any order, with any
 * duplicates, gives the same result. Nothing here is numeric mastery.
 */

export type Status = "satisfied" | "unsatisfied" | "insufficient-evidence" | "not-applicable";

/** Why a rule has its status: a stable code the interface words. */
export type Reason =
  | "evidence-met"
  | "evidence-short"
  | "evidence-unknown"
  | "unavailable"
  | "competency-level"
  | "group-threshold"
  | "authored-exclusion"
  | "no-applicable-children";

export type Evaluation = {
  id: string;
  type: Rule["type"];
  status: Status;
  reason: Reason;
  /** The evidence it counted, one record per distinct item or activity; sorted. */
  evidenceIds: string[];
  /** Distinct items or activities shown (evidence), or children satisfied (groups). */
  counted?: number;
  /** How many it needs. */
  required?: number;
  /** Evidence: items or activities not yet shown, sorted. */
  missing?: string[];
  /** Competency: the level held and the level required. */
  competency?: { id: string; held: Level | null; required: Level };
  /** Unavailable: why no content can meet it. */
  detail?: string;
  children?: Evaluation[];
};

export type CompetencyEvaluation = {
  id: string;
  version: number;
  /** The highest consecutively satisfied level; null is "not yet assessed". */
  level: Level | null;
  /** Every level is evaluated, so later ones still explain what is missing. */
  levels: Record<Level, Evaluation>;
};

/** A qualification's, stamp's or seal's evaluation: one requirement. */
export type QualificationEvaluation = { id: string; version: number; evaluation: Evaluation };

export type PassportEvaluation =
  | { status: "unknown" }
  | { status: "invalid"; problems: Problem[] }
  | {
      status: "known";
      competencies: Record<string, CompetencyEvaluation>;
      qualifications: Record<string, QualificationEvaluation>;
      stamps: Record<string, QualificationEvaluation>;
      seals: Record<string, QualificationEvaluation>;
    };

/** How each source kind must have been established to count. */
const EXPECTED: Readonly<Partial<Record<SourceKind, Verification>>> = {
  lesson: "recorded-completion",
  quiz: "automated-assessment",
  challenge: "automated-assessment",
  "expedition-run": "automated-assessment",
  "lab-run": "experiment-replay",
  "lab-comparison": "experiment-replay",
};

/**
 * Only native, validated evidence of the expected verification counts.
 * Imported and self-reported evidence, sources the content no longer has,
 * invalidated records and optional warm-ups never do (DESIGN-FREEZE 21; issue 158).
 */
export const trusted = (record: EvidenceRecord) =>
  record.origin === "native" &&
  record.integrity === "validated" &&
  !record.warmUp &&
  EXPECTED[record.source.kind] !== undefined &&
  record.verification === EXPECTED[record.source.kind];

/** The trusted evidence, by source, ready to match. */
export type EvidenceContext = {
  bySource: ReadonlyMap<string, readonly EvidenceRecord[]>;
  ids: ReadonlySet<string>;
  /** Older records were left out, so a known failure might hide an older pass. */
  truncated: boolean;
};

const sourceKey = (kind: SourceKind, id: string) => `${kind}\u0000${id}`;

export function evidenceContext(records: readonly EvidenceRecord[], truncated = false): EvidenceContext {
  const bySource = new Map<string, EvidenceRecord[]>();
  const ids = new Set<string>();
  for (const record of records) {
    if (!trusted(record) || ids.has(record.id)) continue;
    ids.add(record.id);
    const key = sourceKey(record.source.kind, record.source.id);
    bySource.set(key, [...(bySource.get(key) ?? []), record]);
  }
  return { bySource, ids, truncated };
}

type Unit = "passed" | "failed" | "unknown";
type Shown = { outcome: Unit; witness?: string };

const ITEM_SOURCE = { quiz: "quiz", test: "challenge", goal: "lab-run", expedition: "expedition-run" } as const;

/**
 * One record's verdict on one item: passed, failed, or undefined when it
 * says nothing (no detail kept, a run that didn't complete, an inconclusive
 * assertion, a different version).
 */
function verdict(rule: EvidenceRule, item: ParsedItem, record: EvidenceRecord, context: EvidenceContext): boolean | undefined {
  const outcome = record.outcome;
  if (rule.version !== undefined && record.source.version !== rule.version) return undefined;
  switch (rule.match) {
    case "lesson-completed":
      return outcome.kind === "completion" ? true : undefined;
    case "challenge-accepted":
    case "quiz-passed":
      return outcome.kind === "assessment" ? outcome.passed : undefined;
    case "item-correct": {
      if (item.kind === "goal") {
        if (outcome.kind !== "experiment" || outcome.termination !== "completed") return undefined;
        const goal = outcome.goals[item.id!];
        return goal === "met" ? true : goal === "not-met" ? false : undefined;
      }
      if (outcome.kind !== "assessment") return undefined;
      const result = outcome.items?.[item.id!];
      return result === undefined ? undefined : result === "passed";
    }
    case "lab-run-all-goals": {
      if (outcome.kind !== "experiment" || outcome.termination !== "completed") return undefined;
      const goals = Object.values(outcome.goals);
      return goals.length > 0 && goals.every((goal) => goal === "met");
    }
    case "lab-assertions-held": {
      if (outcome.kind !== "experiment" || outcome.termination !== "completed") return undefined;
      const assertion = outcome.assertions?.[item.id!];
      return assertion === "passed" ? true : assertion === "failed" ? false : undefined;
    }
    case "controlled-comparison":
      // Both runs it pairs must still be trusted evidence.
      return outcome.kind === "comparison" && context.ids.has(outcome.before) && context.ids.has(outcome.after) ? true : undefined;
  }
}

const SOURCE_FOR: Readonly<Record<Exclude<EvidenceRule["match"], "item-correct">, SourceKind>> = {
  "lesson-completed": "lesson",
  "challenge-accepted": "challenge",
  "quiz-passed": "quiz",
  "lab-run-all-goals": "lab-run",
  "lab-assertions-held": "lab-run",
  "controlled-comparison": "lab-comparison",
};

/** What the evidence shows for one item: passed if any trusted record passed it, failed if some failed and none passed. */
function showItem(rule: EvidenceRule, item: ParsedItem, context: EvidenceContext): Shown {
  const kind = rule.match === "item-correct" ? ITEM_SOURCE[item.kind!] : SOURCE_FOR[rule.match];
  let witness: string | undefined;
  let failed = false;
  for (const record of context.bySource.get(sourceKey(kind, item.slug)) ?? []) {
    const result = verdict(rule, item, record, context);
    if (result === true && (witness === undefined || record.id < witness)) witness = record.id;
    if (result === false) failed = true;
  }
  if (witness !== undefined) return { outcome: "passed", witness };
  return { outcome: failed && !context.truncated ? "failed" : "unknown" };
}

const sorted = (ids: Iterable<string>) => [...new Set(ids)].sort();

/** Enough shown → satisfied; shown + unknown could reach it → insufficient; otherwise unsatisfied. */
const threshold = (shown: number, unknown: number, needed: number): Status =>
  shown >= needed ? "satisfied" : shown + unknown >= needed ? "insufficient-evidence" : "unsatisfied";

/**
 * An evidence leaf counts distinct items or activities, never the same one
 * twice; each counted unit cites one record, the smallest id that shows it.
 */
function evaluateEvidence(rule: EvidenceRule, context: EvidenceContext): Evaluation {
  const units = new Map<string, Shown>();
  for (const item of rule.items) {
    const parsed = parseItem(rule.match, item)!;
    const unit = rule.distinct === "item" ? item : activityOf(rule.match, parsed);
    const shown = showItem(rule, parsed, context);
    const before = units.get(unit);
    if (!before || shown.outcome === "passed" && (before.outcome !== "passed" || shown.witness! < before.witness!) || shown.outcome === "unknown" && before.outcome === "failed") {
      units.set(unit, shown);
    }
  }
  const passed = [...units].filter(([, shown]) => shown.outcome === "passed");
  const unknown = [...units.values()].filter((shown) => shown.outcome === "unknown").length;
  const status = threshold(passed.length, unknown, rule.atLeast);
  return {
    id: rule.id,
    type: "evidence",
    status,
    reason: status === "satisfied" ? "evidence-met" : status === "unsatisfied" ? "evidence-short" : "evidence-unknown",
    evidenceIds: sorted(passed.map(([, shown]) => shown.witness!)),
    counted: passed.length,
    required: rule.atLeast,
    missing: sorted([...units].filter(([, shown]) => shown.outcome !== "passed").map(([unit]) => unit)),
  };
}

/** The status of "at least this level" from a competency's level evaluations. */
export function levelStatus(levels: Record<Level, Evaluation>, required: Level): Status {
  for (const level of LEVELS.slice(0, LEVELS.indexOf(required) + 1)) {
    const status = levels[level].status;
    if (status === "unsatisfied") return "unsatisfied";
    // A level that can't apply can't be held, so nothing above it can be either.
    if (status !== "satisfied") return "insufficient-evidence";
  }
  return "satisfied";
}

/** The highest consecutively satisfied level (cumulative levels, DESIGN-FREEZE 17). */
export function cumulativeLevel(levels: Record<Level, Evaluation>): Level | null {
  let held: Level | null = null;
  for (const level of LEVELS) {
    if (levels[level].status !== "satisfied") break;
    held = level;
  }
  return held;
}

/** Evaluates one rule tree. `competencies` must already hold every competency it refers to. */
export function evaluateRule(rule: Rule, context: EvidenceContext, competencies: Readonly<Record<string, CompetencyEvaluation>> = {}): Evaluation {
  if (rule.applicable === false) return { id: rule.id, type: rule.type, status: "not-applicable", reason: "authored-exclusion", evidenceIds: [] };
  switch (rule.type) {
    case "evidence":
      return evaluateEvidence(rule, context);
    case "unavailable":
      return { id: rule.id, type: "unavailable", status: "insufficient-evidence", reason: "unavailable", evidenceIds: [], detail: rule.reason };
    case "competency": {
      const held = Object.hasOwn(competencies, rule.competency) ? competencies[rule.competency] : undefined;
      return {
        id: rule.id,
        type: "competency",
        status: held ? levelStatus(held.levels, rule.level) : "insufficient-evidence",
        reason: "competency-level",
        evidenceIds: [],
        competency: { id: rule.competency, held: held?.level ?? null, required: rule.level },
      };
    }
    default: {
      const children = rule.children.map((child) => evaluateRule(child, context, competencies));
      const active = children.filter((child) => child.status !== "not-applicable");
      if (active.length === 0) {
        return { id: rule.id, type: rule.type, status: "not-applicable", reason: "no-applicable-children", evidenceIds: [], children };
      }
      // Excluded children leave all/any's denominator; at-least keeps its fixed count.
      const needed = rule.type === "at-least" ? rule.count : rule.type === "all" ? active.length : 1;
      const satisfied = active.filter((child) => child.status === "satisfied");
      const unknown = active.filter((child) => child.status === "insufficient-evidence").length;
      const status = threshold(satisfied.length, unknown, needed);
      return {
        id: rule.id,
        type: rule.type,
        status,
        reason: "group-threshold",
        evidenceIds: status === "satisfied" ? sorted(satisfied.flatMap((child) => child.evidenceIds)) : [],
        counted: satisfied.length,
        required: needed,
        children,
      };
    }
  }
}

function evaluateCompetency(definition: CompetencyDefinition, context: EvidenceContext, done: Record<string, CompetencyEvaluation>): CompetencyEvaluation {
  const levels = Object.fromEntries(LEVELS.map((level) => [level, evaluateRule(definition.levels[level], context, done)])) as Record<Level, Evaluation>;
  return { id: definition.id, version: definition.version, level: cumulativeLevel(levels), levels };
}

/**
 * Evaluates every current definition against the evidence index. Nothing is
 * evaluated when progress couldn't be read (unknown is not empty) or when a
 * definition fails validation.
 */
export function evaluatePassport(registry: Registry, index: EvidenceIndex): PassportEvaluation {
  if (index.status === "unknown") return { status: "unknown" };
  const current = {
    competencies: currentDefinitions(registry.competencies),
    qualifications: currentDefinitions(registry.qualifications),
    stamps: currentDefinitions(registry.stamps ?? []),
    seals: currentDefinitions(registry.seals ?? []),
  };
  const { problems, order } = validateRegistry(current);
  if (problems.length > 0) return { status: "invalid", problems };
  const context = evidenceContext(index.records, index.truncated);
  const byId = new Map<string, CompetencyDefinition>(current.competencies.map((definition) => [definition.id, definition]));
  const competencies: Record<string, CompetencyEvaluation> = {};
  for (const id of order) competencies[id] = evaluateCompetency(byId.get(id)!, context, competencies);
  const requirements = (definitions: readonly RequirementDefinition[]) => {
    const evaluations: Record<string, QualificationEvaluation> = {};
    for (const definition of [...definitions].sort((a, b) => (a.id < b.id ? -1 : 1))) {
      evaluations[definition.id] = { id: definition.id, version: definition.version, evaluation: evaluateRule(definition.requirement, context, competencies) };
    }
    return evaluations;
  };
  return {
    status: "known",
    competencies,
    qualifications: requirements(current.qualifications),
    stamps: requirements(current.stamps),
    seals: requirements(current.seals),
  };
}
