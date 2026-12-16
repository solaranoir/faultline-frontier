import { territoriesById, type TerritoryId } from "../../content/atlas/territories";
import { LEVELS, type Level } from "../../passport/definitions";
import type { Award } from "../../passport/persistence/ledger";
import { currentDefinitions, type PassportEvaluation, type QualificationEvaluation } from "../../passport/rules";
import { REGISTRY } from "./passport-registry";

/** The current definitions the passport shows, by id. */
export const current = {
  competencies: currentDefinitions(REGISTRY.competencies),
  qualifications: currentDefinitions(REGISTRY.qualifications),
  stamps: currentDefinitions(REGISTRY.stamps ?? []),
  seals: currentDefinitions(REGISTRY.seals ?? []),
};

export type Known = Extract<PassportEvaluation, { status: "known" }>;

/** Competencies grouped by domain, territories first in atlas order, then cross-territory. */
export function competencyGroups() {
  const domains = [...new Set(current.competencies.map((definition) => definition.domain))];
  return domains.map((domain) => ({
    domain,
    title: territoriesById.get(domain as TerritoryId)?.title ?? "Cross-territory",
    competencies: current.competencies.filter((definition) => definition.domain === domain),
  }));
}

/** How many competencies hold each level, and how many hold none. */
export function levelCounts(evaluation: Known): { level: Level | null; count: number }[] {
  const held = Object.values(evaluation.competencies).map((each) => each.level);
  return [...LEVELS, null].map((level) => ({ level, count: held.filter((each) => each === level).length }));
}

export const metCount = (evaluations: Record<string, QualificationEvaluation>) =>
  Object.values(evaluations).filter((each) => each.evaluation.status === "satisfied").length;

const titles = new Map<string, string>(
  [...current.competencies, ...current.qualifications, ...current.stamps, ...current.seals].map((definition) => [definition.id, definition.title]),
);

/** A definition's title, for award history; an award of a definition no longer listed keeps its id. */
export const definitionTitle = (id: string) => titles.get(id) ?? id;

export const AWARD_KIND_LABELS: Readonly<Record<Award["kind"], string>> = {
  competency: "Competency endorsement",
  qualification: "Qualification",
  stamp: "Territory stamp",
  seal: "Route seal",
};

/** Newest first, ties by id, so the list is stable. */
export const awardsNewestFirst = (awards: readonly Award[]) =>
  [...awards].sort((a, b) => (a.recordedAt !== b.recordedAt ? (a.recordedAt < b.recordedAt ? 1 : -1) : a.id < b.id ? -1 : 1));
