import type { Progress } from "../../progress/progress-schema";
import type { ProgressLoadStatus } from "../../progress/progress-storage";
import { reflectionEvidence, type Ledger } from "../persistence/ledger";
import { assessmentEvidence, comparisonEvidence, completionEvidence, expeditionEvidence, labEvidence } from "./adapters";
import { dedupe, type Quarantine } from "./identity";
import { MAX_EVIDENCE_RECORDS, type EvidenceRecord } from "./types";

export * from "./types";
export { canonicalId, dedupe, mergeIncoming, relabelImported, type Quarantine } from "./identity";
export { assessmentEvidence, comparisonEvidence, completionEvidence, expeditionEvidence, labEvidence } from "./adapters";

/**
 * The normalized evidence index: every adapter's records plus the ledger's
 * reflections, deduped by canonical identity, minus suppressed ones, plus
 * imported records whose identity no native record holds: imported evidence
 * never displaces native evidence (issue 119). Pure.
 *
 * When progress couldn't be read, the index is `unknown`, not empty: the
 * learner's real evidence is unknown, and nothing may be evaluated as missing.
 */
export type EvidenceIndex =
  | { status: "unknown" }
  | {
      status: "known";
      /** Oldest first, ties broken by id. */
      records: EvidenceRecord[];
      /** Conflicting records: none of them counts. */
      quarantined: Quarantine[];
      /** Evidence ids hidden by a deletion (P6-04-12). */
      suppressed: string[];
      /** True if records past the 10,000 budget were left out, oldest first. */
      truncated: boolean;
    };

const byTime = (a: EvidenceRecord, b: EvidenceRecord) => {
  const at = a.observedAt ?? a.recordedAt;
  const bt = b.observedAt ?? b.recordedAt;
  return at !== bt ? (at < bt ? -1 : 1) : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
};

export function buildEvidenceIndex(progress: Progress, loadStatus: ProgressLoadStatus, ledger: Ledger): EvidenceIndex {
  if (loadStatus !== "loaded") return { status: "unknown" };
  const derived = [
    ...completionEvidence(progress),
    ...assessmentEvidence(progress),
    ...labEvidence(progress),
    ...comparisonEvidence(progress),
    ...expeditionEvidence(progress),
    ...reflectionEvidence(ledger),
  ];
  const { records, quarantined } = dedupe(derived);
  const hidden = new Set(ledger.suppressions.map((suppression) => suppression.evidenceId));
  const known = new Set(records.map((record) => record.id));
  const imported = ledger.imported.filter((record) => !known.has(record.id));
  const visible = [...records, ...imported].filter((record) => !hidden.has(record.id)).sort(byTime);
  const truncated = visible.length > MAX_EVIDENCE_RECORDS;
  return {
    status: "known",
    records: truncated ? visible.slice(-MAX_EVIDENCE_RECORDS) : visible,
    quarantined,
    suppressed: [...hidden].filter((id) => known.has(id)).sort(),
    truncated,
  };
}
