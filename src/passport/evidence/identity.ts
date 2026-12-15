import { stableJson } from "../../sync/records";
import type { EvidenceRecord, SourceRef } from "./types";

/**
 * Canonical identity, dedupe and quarantine (P6-04-07, P6-04-08).
 *
 * A record is identified by its source's kind, id, version and attempt,
 * never by a display title. Two records with one identity and the same
 * outcome are duplicates; with different outcomes they conflict, and a
 * conflict is quarantined: no winner is picked, and imported evidence never
 * overwrites native evidence.
 */

/** `kind:id:version:attempt`, each part URI-encoded; a missing part is empty. */
export function canonicalId(source: SourceRef): string {
  return [source.kind, source.id, source.version ?? "", source.attempt ?? ""].map(encodeURIComponent).join(":");
}

/** What two records with one identity must agree on to be duplicates. */
const content = (record: EvidenceRecord) =>
  stableJson({ source: record.source, outcome: record.outcome, observedAt: record.observedAt, warmUp: record.warmUp });

export type Quarantine = {
  /** The canonical identity the candidates share. */
  id: string;
  /** Every conflicting version, as found: none of them counts. */
  candidates: EvidenceRecord[];
};

export type Merged = {
  records: EvidenceRecord[];
  /** Identities that arrived more than once with the same content: kept once. */
  duplicates: string[];
  quarantined: Quarantine[];
};

/**
 * Dedupes one set of records by canonical identity. Records sharing an
 * identity with different content are all quarantined.
 */
export function dedupe(records: EvidenceRecord[]): Merged {
  const groups = new Map<string, EvidenceRecord[]>();
  for (const record of records) {
    const group = groups.get(record.id);
    if (group) group.push(record);
    else groups.set(record.id, [record]);
  }
  const merged: Merged = { records: [], duplicates: [], quarantined: [] };
  for (const [id, group] of groups) {
    const distinct = new Set(group.map(content));
    if (distinct.size > 1) merged.quarantined.push({ id, candidates: group });
    else {
      merged.records.push(group[0]);
      if (group.length > 1) merged.duplicates.push(id);
    }
  }
  return merged;
}

/**
 * Imported evidence is forcibly relabelled (EVIDENCE-PROVENANCE): origin
 * `imported` and integrity `unverified`, whatever the file says. A
 * reflection stays a self-report.
 */
export function relabelImported(record: EvidenceRecord): EvidenceRecord {
  return { ...record, origin: record.origin === "reflection" ? "reflection" : "imported", integrity: "unverified" };
}

/**
 * Merges incoming (imported) records into existing ones, as an import
 * preview does. Incoming records are relabelled first. An exact duplicate of
 * an existing record is skipped; a conflict with one quarantines the
 * incoming record and leaves the existing one as it was.
 */
export function mergeIncoming(existing: EvidenceRecord[], incoming: EvidenceRecord[]): Merged & { additions: EvidenceRecord[] } {
  const known = new Map(existing.map((record) => [record.id, record]));
  const own = dedupe(incoming.map(relabelImported));
  const additions: EvidenceRecord[] = [];
  const duplicates = [...own.duplicates];
  const quarantined = [...own.quarantined];
  for (const record of own.records) {
    const current = known.get(record.id);
    if (!current) additions.push(record);
    else if (content(current) === content(record)) duplicates.push(record.id);
    else quarantined.push({ id: record.id, candidates: [current, record] });
  }
  return { records: [...existing, ...additions], additions, duplicates, quarantined };
}
