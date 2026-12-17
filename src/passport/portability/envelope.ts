import { z } from "zod";

import { EvidenceRecordSchema } from "../evidence/schema";
import { MAX_EVIDENCE_RECORDS, type EvidenceRecord, type Outcome } from "../evidence/types";
import { AwardSchema, ReflectionSchema, type Award, type Ledger, type Reflection } from "../persistence/ledger";

/**
 * The passport's portable file (7.6, issue 119; kit IMPORT-EXPORT): a
 * versioned JSON envelope of evidence, award snapshots and, if chosen,
 * reflections and a name. Exports are selective by default (decision issue
 * 383, item 3): no name, no reflections, and each outcome as a summary.
 */

export const EXPORT_FORMAT = "faultline-frontier-passport";
export const EXPORT_SCHEMA_VERSION = 1;

/** Kit budget (DESIGN-FREEZE, Scope): an import file's size, checked before parsing. */
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
/** Nesting allowed in a file, checked before validation; a real export nests 5 deep. */
export const MAX_IMPORT_DEPTH = 12;
export const MAX_NAME_CHARS = 120;

/** What the learner chose to include beyond the defaults. */
export type ExportOptions = {
  /** Their reflections' text. */
  reflections: boolean;
  /** Quiz and test results by item, and a lab run's seed, controls, assertions and workload. */
  details: boolean;
  /** A name they typed for this export; nothing stores it. */
  name: string;
};

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = { reflections: false, details: false, name: "" };

const Name = z
  .string()
  .max(MAX_NAME_CHARS)
  .refine((name) => name.trim().length > 0, "a name can't be blank");

export const EnvelopeSchema = z
  .object({
    format: z.literal(EXPORT_FORMAT),
    schemaVersion: z.literal(EXPORT_SCHEMA_VERSION),
    exportedAt: z.string().datetime(),
    contents: z.object({ reflections: z.boolean(), details: z.boolean(), identity: z.boolean() }).strict(),
    identity: z.object({ name: Name }).strict().optional(),
    evidence: z.array(EvidenceRecordSchema).max(MAX_EVIDENCE_RECORDS),
    awards: z.array(AwardSchema).max(1_000),
    reflections: z.array(ReflectionSchema).max(500).optional(),
  })
  .strict()
  .refine((file) => file.contents.identity === (file.identity !== undefined), "identity is present exactly when the file says so")
  .refine((file) => file.contents.reflections === (file.reflections !== undefined), "reflections are present exactly when the file says so")
  .refine((file) => file.evidence.every((record) => record.source.kind !== "reflection"), "reflections travel as reflections, not evidence");

export type Envelope = z.infer<typeof EnvelopeSchema>;

/** An outcome without its details: what a default export keeps. */
export function summarizeOutcome(outcome: Outcome): Outcome {
  switch (outcome.kind) {
    case "assessment": {
      const summary = { ...outcome };
      delete summary.items;
      return summary;
    }
    case "experiment":
      return { kind: "experiment", labId: outcome.labId, termination: outcome.termination, goals: outcome.goals };
    default:
      return outcome;
  }
}

const summarize = (record: EvidenceRecord): EvidenceRecord => ({ ...record, outcome: summarizeOutcome(record.outcome) });

/**
 * P6-07-05: builds the export from what the passport shows: the evidence
 * index's records (reflections travel separately) and the awards recorded
 * here and imported. Quarantined and suppressed records are never exported.
 */
export function buildExport(records: readonly EvidenceRecord[], ledger: Ledger, options: ExportOptions, exportedAt: string): Envelope {
  const name = options.name.trim();
  const evidence = records.filter((record) => record.source.kind !== "reflection").map((record) => (options.details ? record : summarize(record)));
  const exported = new Set(evidence.map((record) => record.id));
  // An award keeps only references to evidence that travels with it; the rest count as redacted.
  const awards: Award[] = [...ledger.awards, ...ledger.importedAwards].map((award) => {
    const kept = award.evidenceIds.filter((id) => exported.has(id));
    return kept.length === award.evidenceIds.length ? award : { ...award, evidenceIds: kept, redacted: award.redacted + award.evidenceIds.length - kept.length };
  });
  return {
    format: EXPORT_FORMAT,
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt,
    contents: { reflections: options.reflections, details: options.details, identity: name.length > 0 },
    ...(name ? { identity: { name } } : {}),
    evidence,
    awards,
    ...(options.reflections ? { reflections: ledger.reflections.map((reflection: Reflection) => reflection) } : {}),
  };
}

export const exportJson = (envelope: Envelope) => JSON.stringify(envelope, null, 2);

/**
 * P6-07-10: the privacy preview. Every field path the file contains, with
 * how many times it occurs, read from the file itself so the preview can't
 * drift from what is written. Array indexes collapse to `[]`.
 */
export function fieldPaths(value: unknown): Map<string, number> {
  const paths = new Map<string, number>();
  const walk = (node: unknown, path: string) => {
    if (Array.isArray(node)) {
      for (const item of node) walk(item, `${path}[]`);
      return;
    }
    if (node && typeof node === "object") {
      for (const [key, child] of Object.entries(node)) {
        // Map keys (item ids, control names, rule ids) are data, not fields.
        const field = MAP_FIELDS.has(path) ? `${path}.*` : path ? `${path}.${key}` : key;
        walk(child, field);
      }
      return;
    }
    paths.set(path, (paths.get(path) ?? 0) + 1);
  };
  walk(value, "");
  return paths;
}

const MAP_FIELDS = new Set([
  "evidence[].outcome.items",
  "evidence[].outcome.controls",
  "evidence[].outcome.goals",
  "evidence[].outcome.assertions",
  "awards[].snapshot.rules",
]);
