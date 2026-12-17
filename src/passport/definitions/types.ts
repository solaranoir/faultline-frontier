import type { TerritoryId } from "../../content/atlas/territories";
import type { ConceptId } from "../../content/concepts";

/**
 * The shape of passport definitions (7.6, issue 116), following the kit's
 * evaluation contract (phase6/docs/REQUIREMENT-EVALUATOR.md): recursive all,
 * any, at-least, evidence and competency rules. The evaluator (issue 118)
 * gives each rule one of four outcomes; nothing here is numeric mastery.
 */

/** Lifecycle (DESIGN-FREEZE 20). Only `published` definitions can award. */
export type DefinitionStatus = "draft" | "review" | "published" | "retired";

/** Four descriptive, cumulative levels (DESIGN-FREEZE 4, 17); "not yet assessed" is the absence of all four. */
export const LEVELS = [
  "introduced",
  "assessed",
  "applied",
  "demonstrated",
] as const;
export type Level = (typeof LEVELS)[number];

export const LEVEL_LABELS: Readonly<Record<Level, string>> = {
  introduced: "Introduced",
  assessed: "Assessed",
  applied: "Applied",
  demonstrated: "Demonstrated",
};

/**
 * What an evidence leaf matches:
 * - `lesson-completed`: items are lesson slugs; completion is participation, the lowest level only.
 * - `item-correct`: items are item keys (`slug/kind/itemId`, as `src/mastery/evidence.ts` builds
 *   them): a correct quiz answer, a passed challenge test, a met lab goal (completed runs only)
 *   or a passed expedition test. Optional warm-up tests are never listed (issue 158).
 * - `lab-run-all-goals`: items are lesson slugs; a completed run of that lesson's lab with every goal met.
 * - `challenge-accepted`: items are lesson slugs; a runner-graded attempt the runner accepted.
 * - `lab-assertions-held`: items are `slug/assertionId`; a completed run in which the lab's
 *   assertion held. Recorded with each run since issue 117; older runs have none (unknown).
 * - `quiz-passed`: items are lesson slugs; a quiz attempt that reached the pass mark (route seals,
 *   decision issue 380 item 2).
 * - `controlled-comparison`: items are lesson slugs; two completed runs of the same lab, model
 *   version and seed, with different controls: an earlier one that missed a goal and a later one
 *   that met them all. Derived from the run history; approved in decision issue 372.
 */
export type EvidenceMatch =
  | "lesson-completed"
  | "item-correct"
  | "lab-run-all-goals"
  | "challenge-accepted"
  | "lab-assertions-held"
  | "quiz-passed"
  | "controlled-comparison";

/**
 * Applicability is explicit and reviewed (the kit's evaluation contract): a
 * rule marked `applicable: false` leaves an all/any group's denominator, and
 * an at-least group keeps its fixed count. A group with no applicable children
 * is not applicable, and never awards.
 */
type Applicability = { applicable?: false };

export type EvidenceRule = Applicability & {
  type: "evidence";
  id: string;
  match: EvidenceMatch;
  items: readonly string[];
  atLeast: number;
  /** Count distinct items, or distinct activities (`slug/kind`: a lesson's quiz, challenge or lab, or an expedition). */
  distinct: "item" | "activity";
  /**
   * Pins the content version a record must carry: a lab's `model@version`.
   * Only for the lab matches (`lab-run-all-goals`, `lab-assertions-held`,
   * `controlled-comparison`); records of any other version never count.
   */
  version?: string;
};

export type CompetencyRule = Applicability & {
  type: "competency";
  id: string;
  competency: ConceptId;
  level: Level;
};

export type GroupRule = Applicability & {
  type: "all" | "any";
  id: string;
  children: readonly Rule[];
  /** Children may count the same evidence (the contract forbids reuse unless authored). */
  reuseEvidence?: boolean;
};

export type AtLeastRule = Applicability & {
  type: "at-least";
  id: string;
  count: number;
  children: readonly Rule[];
  reuseEvidence?: boolean;
};

/** A requirement no current content can meet. It evaluates as insufficient evidence, never as met. */
export type UnavailableRule = Applicability & {
  type: "unavailable";
  id: string;
  reason: string;
};

export type Rule =
  EvidenceRule | CompetencyRule | GroupRule | AtLeastRule | UnavailableRule;

export type CompetencyDefinition = {
  id: ConceptId;
  version: number;
  status: DefinitionStatus;
  title: string;
  domain: string;
  /** Cumulative: a learner holds the highest level whose rule, and every lower one, is satisfied. */
  levels: Readonly<Record<Level, Rule>>;
};

export type QualificationDefinition = {
  id: string;
  version: number;
  status: DefinitionStatus;
  title: string;
  /** The root requirement: all of it, never a weaker substitute (phase6/qualifications). */
  requirement: Rule;
  /** Why it is still a draft, when it is. */
  draftReasons: readonly string[];
};

/**
 * A territory stamp (decision issue 380, item 1): every competency of the
 * territory held at Assessed or above. The cross-territory competencies
 * belong to no territory and have no stamp.
 */
export type StampDefinition = {
  id: string;
  version: number;
  status: DefinitionStatus;
  title: string;
  territory: TerritoryId;
  requirement: Rule;
  draftReasons: readonly string[];
};

/**
 * An Atlas Route seal (decision issue 365, item 4; decision issue 380, item 2):
 * every required lesson of the route completed and its quiz passed.
 */
export type SealDefinition = {
  id: string;
  version: number;
  status: DefinitionStatus;
  title: string;
  /** The Atlas Route id (`src/content/atlas/routes.ts`). */
  route: string;
  requirement: Rule;
  draftReasons: readonly string[];
};
