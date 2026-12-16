import {
  LEVELS,
  type CompetencyDefinition,
  type EvidenceMatch,
  type EvidenceRule,
  type QualificationDefinition,
  type Rule,
  type SealDefinition,
  type StampDefinition,
} from "../definitions/types";

/**
 * Validation before evaluation (7.6, issue 118; P6-05-02 and -05): the kit's
 * evaluation contract evaluates nothing until every definition is bounded,
 * every threshold is possible, every reference resolves and the competency
 * graph is acyclic. Pure; it reports every problem it finds.
 */

/** Kit budgets (DESIGN-FREEZE, Scope; decision issue 365, item 7). */
export const MAX_RULE_DEPTH = 12;
export const MAX_RULE_NODES = 500;

export type Registry = {
  competencies: readonly CompetencyDefinition[];
  qualifications: readonly QualificationDefinition[];
  /** Territory stamps and route seals (issue 91); absent means none. */
  stamps?: readonly StampDefinition[];
  seals?: readonly SealDefinition[];
};

/** Every definition with a single requirement: qualifications, stamps and seals. */
export type RequirementDefinition = QualificationDefinition | StampDefinition | SealDefinition;

export type ProblemCode =
  | "depth"
  | "nodes"
  | "duplicate-id"
  | "duplicate-version"
  | "empty-group"
  | "threshold"
  | "items"
  | "version"
  | "unavailable"
  | "reuse"
  | "reference"
  | "cycle";

export type Problem = { definition: string; rule?: string; code: ProblemCode; detail: string };

export type ItemKind = "quiz" | "test" | "goal" | "expedition";

export type ParsedItem = { slug: string; kind?: ItemKind; id?: string };

/** Matches over sources that record a content version. */
const VERSIONED: ReadonlySet<EvidenceMatch> = new Set(["lab-run-all-goals", "lab-assertions-held", "controlled-comparison"]);

/**
 * An evidence item's parts. `item-correct` items are `slug/kind/itemId` (the
 * id may itself contain slashes), `lab-assertions-held` items are
 * `slug/assertionId`, and every other match names a lesson slug.
 */
export function parseItem(match: EvidenceMatch, item: string): ParsedItem | undefined {
  if (match === "item-correct") {
    const found = /^([^/]+)\/(quiz|test|goal|expedition)\/(.+)$/.exec(item);
    return found ? { slug: found[1], kind: found[2] as ItemKind, id: found[3] } : undefined;
  }
  if (match === "lab-assertions-held") {
    const found = /^([^/]+)\/([^/]+)$/.exec(item);
    return found ? { slug: found[1], id: found[2] } : undefined;
  }
  return /^[^/]+$/.test(item) ? { slug: item } : undefined;
}

const ACTIVITY: Readonly<Record<ItemKind, string>> = { quiz: "quiz", test: "challenge", goal: "lab", expedition: "expedition" };

/** The activity an item belongs to: a lesson's quiz, challenge or lab, a lesson itself, or an expedition. */
export function activityOf(match: EvidenceMatch, item: ParsedItem): string {
  switch (match) {
    case "item-correct":
      return `${item.slug}/${ACTIVITY[item.kind!]}`;
    case "lesson-completed":
      return `${item.slug}/lesson`;
    case "challenge-accepted":
      return `${item.slug}/challenge`;
    case "quiz-passed":
      return `${item.slug}/quiz`;
    case "lab-run-all-goals":
    case "lab-assertions-held":
    case "controlled-comparison":
      return `${item.slug}/lab`;
  }
}

export const isGroup = (rule: Rule): rule is Extract<Rule, { children: readonly Rule[] }> =>
  rule.type === "all" || rule.type === "any" || rule.type === "at-least";

/** The roots a definition evaluates: a competency's four levels, or a qualification's requirement. */
export function rootsOf(definition: CompetencyDefinition | RequirementDefinition): Rule[] {
  return "levels" in definition ? LEVELS.map((level) => definition.levels[level]) : [definition.requirement];
}

/** The competencies a rule refers to, anywhere in it. */
export function competencyRefs(rule: Rule): string[] {
  const found = new Set<string>();
  const stack: Rule[] = [rule];
  while (stack.length > 0) {
    const next = stack.pop()!;
    if (next.type === "competency") found.add(next.competency);
    else if (isGroup(next)) stack.push(...next.children);
  }
  return [...found].sort();
}

/** The `match|item` keys an evidence subtree can count, stopping at competency references. */
function evidenceKeys(rule: Rule): Set<string> {
  const keys = new Set<string>();
  const stack: Rule[] = [rule];
  while (stack.length > 0) {
    const next = stack.pop()!;
    if (next.type === "evidence") for (const item of next.items) keys.add(`${next.match}|${item}`);
    else if (isGroup(next)) stack.push(...next.children);
  }
  return keys;
}

function checkEvidence(rule: EvidenceRule, report: (code: ProblemCode, detail: string) => void) {
  if (rule.items.length === 0) return report("items", "an evidence rule lists no items");
  if (new Set(rule.items).size !== rule.items.length) report("items", "an item is listed twice");
  const parsed = rule.items.map((item) => parseItem(rule.match, item));
  const bad = rule.items.filter((_, index) => !parsed[index]);
  if (bad.length > 0) report("items", `malformed for ${rule.match}: ${bad.join(", ")}`);
  const units =
    rule.distinct === "item"
      ? rule.items.length
      : new Set(parsed.filter((item): item is ParsedItem => item !== undefined).map((item) => activityOf(rule.match, item))).size;
  if (!Number.isInteger(rule.atLeast) || rule.atLeast < 1 || rule.atLeast > units) {
    report("threshold", `asks for ${rule.atLeast} of ${units} distinct ${rule.distinct === "item" ? "items" : "activities"}`);
  }
  if (rule.version !== undefined && (!VERSIONED.has(rule.match) || rule.version.length === 0)) {
    report("version", `${rule.match} sources record no content version to pin`);
  }
}

/**
 * Validates the whole registry. Returns every problem, and the competencies
 * in dependency order (each after the competencies its levels refer to).
 */
export function validateRegistry(registry: Registry): { problems: Problem[]; order: string[] } {
  const problems: Problem[] = [];
  const competencyIds = new Set<string>(registry.competencies.map((definition) => definition.id));
  const versions = new Set<string>();
  const definitions = [...registry.competencies, ...registry.qualifications, ...(registry.stamps ?? []), ...(registry.seals ?? [])];

  for (const definition of definitions) {
    const key = `${definition.id}@${definition.version}`;
    if (versions.has(key)) problems.push({ definition: definition.id, code: "duplicate-version", detail: `${key} is defined twice` });
    versions.add(key);
    let nodes = 0;
    // Rule ids are unique within a definition version: an award's snapshot is keyed by them.
    const ruleIds = new Set<string>();
    for (const root of rootsOf(definition)) {
      // An explicit stack, so a malicious depth can't exhaust the call stack.
      const stack: [Rule, number][] = [[root, 1]];
      while (stack.length > 0) {
        const [rule, depth] = stack.pop()!;
        const report = (code: ProblemCode, detail: string) => problems.push({ definition: definition.id, rule: rule.id, code, detail });
        if (++nodes > MAX_RULE_NODES) {
          report("nodes", `more than ${MAX_RULE_NODES} rule nodes`);
          break;
        }
        if (depth > MAX_RULE_DEPTH) {
          report("depth", `deeper than ${MAX_RULE_DEPTH} levels`);
          continue;
        }
        if (ruleIds.has(rule.id)) report("duplicate-id", `rule id ${rule.id} is used twice`);
        ruleIds.add(rule.id);
        switch (rule.type) {
          case "evidence":
            checkEvidence(rule, report);
            break;
          case "competency":
            if (!competencyIds.has(rule.competency)) report("reference", `no competency ${rule.competency}`);
            if (!LEVELS.includes(rule.level)) report("reference", `no level ${String(rule.level)}`);
            break;
          case "unavailable":
            if (rule.reason.trim().length === 0) report("unavailable", "an unavailable rule must say why");
            break;
          default: {
            if (rule.children.length === 0) {
              report("empty-group", `an empty ${rule.type} group`);
              break;
            }
            if (rule.type === "at-least" && (!Number.isInteger(rule.count) || rule.count < 1 || rule.count > rule.children.length)) {
              report("threshold", `at-least ${rule.count} of ${rule.children.length} children`);
            }
            if (!rule.reuseEvidence) {
              const seen = new Map<string, string>();
              for (const child of rule.children) {
                for (const key of evidenceKeys(child)) {
                  const other = seen.get(key);
                  if (other !== undefined && other !== child.id) report("reuse", `${child.id} and ${other} both count ${key} without reuseEvidence`);
                  seen.set(key, child.id);
                }
              }
            }
            for (const child of [...rule.children].reverse()) stack.push([child, depth + 1]);
          }
        }
      }
    }
  }

  // The competency graph: topological order, rejecting cycles (decision issue 365, item 5).
  const edges = new Map<string, string[]>();
  for (const definition of registry.competencies) {
    // Every version's references, so no version can close a cycle.
    const refs = rootsOf(definition).flatMap(competencyRefs).filter((id) => competencyIds.has(id));
    edges.set(definition.id, [...new Set([...(edges.get(definition.id) ?? []), ...refs])].sort());
  }
  const order: string[] = [];
  const state = new Map<string, "visiting" | "done">();
  const visit = (id: string, path: string[]) => {
    const seen = state.get(id);
    if (seen === "done") return;
    if (seen === "visiting") {
      problems.push({ definition: id, code: "cycle", detail: `competency cycle: ${[...path.slice(path.indexOf(id)), id].join(" → ")}` });
      return;
    }
    state.set(id, "visiting");
    for (const next of edges.get(id) ?? []) visit(next, [...path, id]);
    state.set(id, "done");
    order.push(id);
  };
  for (const id of [...edges.keys()].sort()) visit(id, []);
  return { problems, order };
}
