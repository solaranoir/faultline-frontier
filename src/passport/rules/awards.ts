import { LEVELS, type CompetencyDefinition, type Level } from "../definitions/types";
import type { EvidenceIndex } from "../evidence";
import { awardId, recordAward, type Award, type Ledger } from "../persistence/ledger";
import type { CommitFailure, LedgerRepository } from "../persistence/repository";
import type { Evaluation, PassportEvaluation, QualificationEvaluation, Status } from "./evaluate";
import { currentDefinitions, definitionDigest, type Definition } from "./lifecycle";
import type { Registry, RequirementDefinition } from "./validate";

/**
 * Award records (7.6, issue 118; P6-05-10 to -12; DESIGN-FREEZE 14, 19, 23).
 *
 * - Kinds: competency levels, qualifications, territory stamps and route seals (issue 91).
 * - Only a **published** definition with a **satisfied** root awards, and only
 *   if every competency it relies on is published too, so its meaning can't
 *   shift under it. A competency awards once per level it holds.
 * - An award is recorded once per definition version (and level), whatever
 *   tab or evaluation records it: issuing is idempotent.
 * - **Current eligibility is separate from awards.** An award is never
 *   withdrawn when evidence later goes missing (progress keeps only recent
 *   runs and attempts), when a new version is published, or with time: there
 *   is no expiry. Deleted evidence marks it affected (`deleteEvidence`), and
 *   `awardStanding` reports conflicting evidence.
 */

export type AwardCandidate = Omit<Award, "id" | "affected" | "redacted">;

/** Every rule's outcome, by id: the award's evaluation snapshot. */
function ruleStatuses(evaluation: Evaluation, into: Record<string, Status> = {}): Record<string, Status> {
  into[evaluation.id] = evaluation.status;
  for (const child of evaluation.children ?? []) ruleStatuses(child, into);
  return into;
}

/** The satisfied competency references that carried a satisfied evaluation. */
function reliedOn(evaluation: Evaluation): { id: string; required: Level }[] {
  if (evaluation.status !== "satisfied") return [];
  if (evaluation.competency) return [{ id: evaluation.competency.id, required: evaluation.competency.required }];
  return (evaluation.children ?? []).flatMap(reliedOn);
}

/**
 * The awards the evaluation earns now, in a stable order: competency levels
 * first, lowest first, then qualifications. Nothing when the evidence is
 * unknown or a definition is invalid.
 */
export async function eligibleAwards(
  registry: Registry,
  result: PassportEvaluation,
  recordedAt: string,
  digestOf: (definition: Definition) => Promise<string> = definitionDigest,
): Promise<AwardCandidate[]> {
  if (result.status !== "known") return [];
  const competencies = new Map<string, CompetencyDefinition>(currentDefinitions(registry.competencies).map((definition) => [definition.id, definition]));
  const byIdOf = (definitions: readonly RequirementDefinition[]) =>
    new Map<string, RequirementDefinition>(currentDefinitions(definitions).map((definition) => [definition.id, definition]));
  const qualifications = byIdOf(registry.qualifications);

  /** The level awards an evaluation relies on, or undefined if one of their definitions isn't published. */
  const relies = (evaluation: Evaluation): string[] | undefined => {
    const ids: string[] = [];
    for (const { id, required } of reliedOn(evaluation)) {
      const definition = competencies.get(id);
      if (definition?.status !== "published") return undefined;
      for (const level of LEVELS.slice(0, LEVELS.indexOf(required) + 1)) ids.push(awardId(id, definition.version, level));
    }
    return [...new Set(ids)].sort();
  };

  const candidates: AwardCandidate[] = [];
  const base = { recordedAt, origin: "native" as const };
  for (const [id, competency] of [...Object.entries(result.competencies)].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const definition = competencies.get(id);
    if (definition?.status !== "published" || definition.version !== competency.version || competency.level === null) continue;
    const digest = await digestOf(definition);
    for (const level of LEVELS.slice(0, LEVELS.indexOf(competency.level) + 1)) {
      const evaluation = competency.levels[level];
      const relied = relies(evaluation);
      if (!relied) break;
      candidates.push({
        ...base,
        kind: "competency",
        definitionId: id,
        version: definition.version,
        level,
        digest,
        evidenceIds: evaluation.evidenceIds,
        snapshot: { rules: ruleStatuses(evaluation), relies: relied },
      });
    }
  }
  const requirementAwards = async (
    kind: "qualification" | "stamp" | "seal",
    evaluations: Record<string, QualificationEvaluation>,
    definitions: ReadonlyMap<string, RequirementDefinition>,
  ) => {
    for (const [id, each] of [...Object.entries(evaluations)].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const definition = definitions.get(id);
      const evaluation = each.evaluation;
      if (definition?.status !== "published" || definition.version !== each.version || evaluation.status !== "satisfied") continue;
      const relied = relies(evaluation);
      if (!relied) continue;
      candidates.push({
        ...base,
        kind,
        definitionId: id,
        version: definition.version,
        digest: await digestOf(definition),
        evidenceIds: evaluation.evidenceIds,
        snapshot: { rules: ruleStatuses(evaluation), relies: relied },
      });
    }
  };
  await requirementAwards("qualification", result.qualifications, qualifications);
  await requirementAwards("stamp", result.stamps, byIdOf(registry.stamps ?? []));
  await requirementAwards("seal", result.seals, byIdOf(registry.seals ?? []));
  return candidates;
}

/** Records every candidate not already recorded. Returns the same ledger when there is nothing new. */
export const applyAwards = (ledger: Ledger, candidates: readonly AwardCandidate[]): Ledger => candidates.reduce(recordAward, ledger);

export type IssueResult =
  | { ok: true; ledger: Ledger; issued: string[] }
  | { ok: false; reason: CommitFailure; ledger: Ledger };

/**
 * Issues the candidates through the repository. A commit names the revision
 * it read; if another tab committed first, it reads again and retries, and
 * the awards that tab already recorded are left as they are (idempotent).
 */
export function issueAwards(repository: LedgerRepository, candidates: readonly AwardCandidate[], attempts = 3): IssueResult {
  let current = repository.read();
  for (let attempt = 0; attempt < attempts; attempt++) {
    const before = new Set(current.awards.map((award) => award.id));
    if (applyAwards(current, candidates) === current) return { ok: true, ledger: current, issued: [] };
    const result = repository.commit(current.revision, (ledger) => applyAwards(ledger, candidates));
    if (result.ok) return { ok: true, ledger: result.ledger, issued: result.ledger.awards.map((award) => award.id).filter((id) => !before.has(id)) };
    if (result.reason !== "stale") return result;
    current = result.ledger;
  }
  return { ok: false, reason: "stale", ledger: current };
}

export type AwardStanding = "recorded" | "affected";

/**
 * An award's standing now: affected if deletion marked it, if it relied on
 * an affected award, or if evidence it cites is now in conflict. Evidence
 * that is merely gone (pruned from progress) leaves it recorded.
 */
export function awardStanding(award: Award, ledger: Ledger, index: EvidenceIndex): AwardStanding {
  if (award.affected) return "affected";
  const affected = new Set(ledger.awards.filter((each) => each.affected).map((each) => each.id));
  if (award.snapshot.relies.some((id) => affected.has(id))) return "affected";
  if (index.status === "known") {
    const conflicting = new Set(index.quarantined.map((each) => each.id));
    if (award.evidenceIds.some((id) => conflicting.has(id))) return "affected";
  }
  return "recorded";
}
