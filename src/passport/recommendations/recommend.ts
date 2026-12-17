import type { EvidenceMatch, EvidenceRule, Level, Rule } from "../definitions/types";
import { LEVELS } from "../definitions/types";
import type { Evaluation, PassportEvaluation, Registry, RequirementDefinition } from "../rules";
import { activityOf, currentDefinitions, parseItem } from "../rules";

/**
 * Evidence-gap recommendations (7.6, issue 120; P6-08-01 to -04;
 * DESIGN-FREEZE 12, 27). Every evidence requirement a stamp, seal or
 * qualification still lacks is mapped to the destination that can produce
 * that evidence, then ranked deterministically: priority, then authored
 * order, then destination id, then requirement id. Unavailable activities
 * and destinations that produce no evidence are left out; with nothing
 * left, the caller falls back to the Trail Guide (issue 112).
 *
 * Pure: the same definitions and evaluation, in any order, give the same
 * ranking. It suggests; it never scores the learner.
 */

/** What a destination is: a lesson (mission), its lab, or an expedition. */
export type DestinationKind = "mission" | "lab" | "expedition";

/** The activity within a lesson that the evidence comes from. */
export type Activity = "lesson" | "quiz" | "challenge" | "lab" | "expedition";

/** The credential a gap blocks. Priority follows this order (decision issue 386, item 1). */
export type CredentialKind = "seal" | "stamp" | "qualification";

export const CREDENTIAL_PRIORITY: Readonly<Record<CredentialKind, number>> = { seal: 1, stamp: 2, qualification: 3 };

export type Candidate = {
  /** The destination's id: `mission:<slug>`, `lab:<labId>` or `expedition:<slug>`. */
  destinationId: string;
  /** The evidence rule it would help satisfy. */
  requirementId: string;
  priority: number;
  /** Position in the authored definitions, depth first. */
  authoredOrder: number;
  available: boolean;
  producesEvidence: boolean;
  reason: GapReason;
};

/** Why a destination is suggested: everything the interface needs to word it. */
export type GapReason = {
  credential: { kind: CredentialKind; id: string; title: string; draft: boolean };
  /** The competency the requirement belongs to, when it is reached through one. */
  competency?: { id: string; level: Level };
  match: EvidenceMatch;
  activity: Activity;
  /** Items or activities this destination could still show for the requirement, sorted. */
  missing: string[];
  /** How many the requirement has, and needs. */
  counted: number;
  required: number;
};

/**
 * Resolves an activity to the destination that offers it. Undefined means no
 * shipped destination offers it, so it produces no evidence.
 */
export type ResolveDestination = (slug: string, activity: Activity) => string | undefined;

export type GapInput = {
  registry: Registry;
  evaluation: PassportEvaluation;
  resolve: ResolveDestination;
  /** False for a destination that can't be opened (release gating). Defaults to always. */
  isAvailable?: (destinationId: string) => boolean;
};

type Credential = GapReason["credential"];

const isGroup = (rule: Rule): rule is Extract<Rule, { children: readonly Rule[] }> =>
  rule.type === "all" || rule.type === "any" || rule.type === "at-least";

const OPEN = new Set(["unsatisfied", "insufficient-evidence"]);

/** `slug/activity` → its parts. */
function splitActivity(unit: string): { slug: string; activity: Activity } {
  const at = unit.lastIndexOf("/");
  return { slug: unit.slice(0, at), activity: unit.slice(at + 1) as Activity };
}

/** The activity a missing unit (an item or an activity) belongs to. */
function activityFor(rule: EvidenceRule, unit: string): { slug: string; activity: Activity } | undefined {
  if (rule.distinct === "activity") return splitActivity(unit);
  const parsed = parseItem(rule.match, unit);
  return parsed ? splitActivity(activityOf(rule.match, parsed)) : undefined;
}

/** The unit an item is counted as: itself, or its activity. */
function unitOf(rule: EvidenceRule, item: string): string | undefined {
  if (rule.distinct === "item") return item;
  const parsed = parseItem(rule.match, item);
  return parsed && activityOf(rule.match, parsed);
}

/**
 * P6-08-01: every open evidence requirement, mapped to destinations. Seals,
 * then stamps, then qualifications, each in authored order; within one, the
 * requirement tree depth first, and a competency rule expands into the
 * levels it still needs. A requirement no content can meet (`unavailable`)
 * maps to nothing and is reported as producing no evidence.
 */
export function evidenceGaps(input: GapInput): Candidate[] {
  const { registry, evaluation, resolve } = input;
  if (evaluation.status !== "known") return [];
  const isAvailable = input.isAvailable ?? (() => true);
  // The evaluation is of the current version of each definition, so walk those.
  const competencies = new Map(currentDefinitions(registry.competencies).map((definition) => [definition.id, definition]));
  const candidates: Candidate[] = [];
  let order = 0;

  const groups: [CredentialKind, readonly RequirementDefinition[], Record<string, { evaluation: Evaluation }>][] = [
    ["seal", currentDefinitions(registry.seals ?? []), evaluation.seals],
    ["stamp", currentDefinitions(registry.stamps ?? []), evaluation.stamps],
    ["qualification", currentDefinitions(registry.qualifications), evaluation.qualifications],
  ];

  for (const [kind, definitions, results] of groups) {
    for (const definition of definitions) {
      const result = Object.hasOwn(results, definition.id) ? results[definition.id] : undefined;
      if (!result) continue;
      const credential: Credential = { kind, id: definition.id, title: definition.title, draft: definition.status !== "published" };
      walk(definition.requirement, result.evaluation, credential, undefined, new Set());
    }
  }
  return candidates;

  function walk(rule: Rule, result: Evaluation, credential: Credential, competency: GapReason["competency"], seen: Set<string>): void {
    if (!OPEN.has(result.status)) return;
    if (rule.type === "evidence") return leaf(rule, result, credential, competency);
    if (rule.type === "unavailable") {
      candidates.push({
        destinationId: "",
        requirementId: rule.id,
        priority: CREDENTIAL_PRIORITY[credential.kind],
        authoredOrder: order++,
        available: false,
        producesEvidence: false,
        reason: { credential, competency, match: "lesson-completed", activity: "lesson", missing: [], counted: 0, required: 1 },
      });
      return;
    }
    if (rule.type === "competency") {
      const definition = competencies.get(rule.competency);
      const known = evaluation as Extract<PassportEvaluation, { status: "known" }>;
      const held = Object.hasOwn(known.competencies, rule.competency) ? known.competencies[rule.competency] : undefined;
      if (!definition || !held) return;
      for (const level of LEVELS.slice(0, LEVELS.indexOf(rule.level) + 1)) {
        const key = `${rule.competency}@${level}`;
        if (seen.has(key)) continue;
        seen.add(key);
        walk(definition.levels[level], held.levels[level], credential, { id: rule.competency, level }, seen);
      }
      return;
    }
    if (isGroup(rule)) rule.children.forEach((child, i) => result.children?.[i] && walk(child, result.children[i], credential, competency, seen));
  }

  function leaf(rule: EvidenceRule, result: Evaluation, credential: Credential, competency: GapReason["competency"]): void {
    // One candidate per destination per requirement, listing what it could still show.
    const byDestination = new Map<string, { activity: Activity; missing: string[]; available: boolean }>();
    const unresolved: { activity: Activity; missing: string[] }[] = [];
    // In authored item order, so a route's lessons are suggested in route order.
    const missing = new Set(result.missing ?? []);
    const authored = [...new Set(rule.items.map((item) => unitOf(rule, item)))].filter((unit) => unit !== undefined && missing.delete(unit)) as string[];
    for (const unit of [...authored, ...[...missing].sort()]) {
      const found = activityFor(rule, unit);
      if (!found) continue;
      const destinationId = resolve(found.slug, found.activity);
      if (destinationId === undefined) {
        unresolved.push({ activity: found.activity, missing: [unit] });
        continue;
      }
      const entry = byDestination.get(destinationId) ?? { activity: found.activity, missing: [], available: isAvailable(destinationId) };
      entry.missing.push(unit);
      byDestination.set(destinationId, entry);
    }
    const base = { requirementId: rule.id, priority: CREDENTIAL_PRIORITY[credential.kind] };
    const reasonFor = (activity: Activity, missing: string[]): GapReason => ({
      credential,
      competency,
      match: rule.match,
      activity,
      missing: [...missing].sort(),
      counted: result.counted ?? 0,
      required: result.required ?? rule.atLeast,
    });
    for (const [destinationId, entry] of byDestination) {
      candidates.push({ ...base, destinationId, authoredOrder: order++, available: entry.available, producesEvidence: true, reason: reasonFor(entry.activity, entry.missing) });
    }
    for (const entry of unresolved) {
      candidates.push({ ...base, destinationId: "", authoredOrder: order++, available: false, producesEvidence: false, reason: reasonFor(entry.activity, entry.missing) });
    }
  }
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** P6-08-02, -03: the strict total order. */
export const compareCandidates = (a: Candidate, b: Candidate) =>
  a.priority - b.priority || a.authoredOrder - b.authoredOrder || cmp(a.destinationId, b.destinationId) || cmp(a.requirementId, b.requirementId);

/** Ranks the candidates that can be acted on: available, and producing evidence. */
export function rankCandidates(candidates: readonly Candidate[]): Candidate[] {
  return candidates.filter((candidate) => candidate.available && candidate.producesEvidence).sort(compareCandidates);
}

/** A destination worth suggesting, and every open requirement it serves, best first. */
export type Suggestion = { destinationId: string; serves: Candidate[] };

/**
 * The ranked destinations: each appears once, at the rank of its best
 * candidate, carrying every requirement it would help with.
 */
export function rankDestinations(candidates: readonly Candidate[]): Suggestion[] {
  const suggestions = new Map<string, Suggestion>();
  for (const candidate of rankCandidates(candidates)) {
    const suggestion = suggestions.get(candidate.destinationId);
    if (suggestion) suggestion.serves.push(candidate);
    else suggestions.set(candidate.destinationId, { destinationId: candidate.destinationId, serves: [candidate] });
  }
  return [...suggestions.values()];
}
