import { LEVELS } from "../../passport/definitions";
import type { EvidenceRecord } from "../../passport/evidence";
import type { Award, Ledger } from "../../passport/persistence/ledger";
import type { ExportOptions } from "../../passport/portability/envelope";
import type { Portfolio, PortfolioLine } from "../../passport/portability/markdown";
import type { PassportEvaluation, QualificationEvaluation } from "../../passport/rules";
import { evidenceTitle, ORIGIN_LABELS, outcomeSummary } from "./evidence-labels";
import { DRAFT_LABEL, levelLabel, STATUS_LABELS } from "./labels";
import { current } from "./selectors";

/**
 * The portfolio's content in words (P6-07-06), from the same evaluation and
 * records the pages show. What the learner left out of an export is left out
 * here too.
 */

const day = (iso: string) => iso.slice(0, 10);

/** Historical if an award was recorded, otherwise the current status. */
function standing(definition: { id: string; status: string }, evaluations: Record<string, QualificationEvaluation> | undefined, awards: Award[]): string {
  const recorded = awards.find((award) => award.definitionId === definition.id);
  if (recorded) return recorded.origin === "imported" ? `imported, historical, recorded ${day(recorded.recordedAt)}` : `recorded ${day(recorded.recordedAt)}`;
  const status = evaluations?.[definition.id]?.evaluation.status;
  const text = status ? `currently ${STATUS_LABELS[status].toLowerCase()}` : "status unknown";
  return definition.status === "published" ? text : `${text} (${DRAFT_LABEL.toLowerCase()})`;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function buildPortfolio(
  evaluation: PassportEvaluation,
  ledger: Ledger,
  records: readonly EvidenceRecord[],
  options: ExportOptions,
  exportedAt: string,
): Portfolio {
  const known = evaluation.status === "known" ? evaluation : undefined;
  const awards = [...ledger.awards, ...ledger.importedAwards];

  const qualifications: PortfolioLine[] = current.qualifications.map((definition) => ({
    title: definition.title,
    detail: [`definition version ${definition.version}`, standing(definition, known?.qualifications, awards)],
  }));

  const competencies: PortfolioLine[] = known
    ? current.competencies.flatMap((definition) => {
        const result = known.competencies[definition.id];
        if (!result?.level) return [];
        const held = LEVELS.slice(0, LEVELS.indexOf(result.level) + 1);
        const evidence = new Set(held.flatMap((level) => result.levels[level].evidenceIds));
        return [{ title: definition.title, detail: [levelLabel(result.level), plural(evidence.size, "evidence record", "evidence records")] }];
      })
    : [];

  const experiments: PortfolioLine[] = records
    .filter((record) => record.outcome.kind === "experiment")
    .map((record) => {
      const outcome = record.outcome as Extract<EvidenceRecord["outcome"], { kind: "experiment" }>;
      const detail = [`run ${record.source.attempt ?? "unnamed"}`, `lab ${outcome.labId}${record.source.version ? `, model ${record.source.version}` : ""}`, outcomeSummary(record)];
      if (options.details) {
        if (outcome.seed !== undefined) detail.push(`seed ${outcome.seed}`);
        if (outcome.controls) detail.push(`settings ${Object.entries(outcome.controls).map(([key, value]) => `${key}=${value}`).join(", ") || "default"}`);
        if (outcome.assertions) detail.push(`checks ${Object.entries(outcome.assertions).map(([key, value]) => `${key} ${value}`).join(", ")}`);
      }
      detail.push(`limitation: ${ORIGIN_LABELS[record.origin].toLowerCase()}, replayed by the lab's own simulator`);
      return { title: evidenceTitle(record), detail };
    });

  const expeditions: PortfolioLine[] = current.seals.map((definition) => ({
    title: definition.title,
    detail: [`definition version ${definition.version}`, standing(definition, known?.seals, awards)],
  }));

  const name = options.name.trim();
  return {
    ...(name ? { name } : {}),
    exportedAt,
    qualifications,
    competencies,
    experiments,
    expeditions,
    ...(options.reflections
      ? { reflections: ledger.reflections.map((reflection) => ({ text: reflection.text, detail: [`written ${day(reflection.createdAt)}`] })) }
      : {}),
  };
}
