import { stableJson } from "../../sync/records";
import { dedupe, relabelImported, type Quarantine } from "../evidence/identity";
import { MAX_EVIDENCE_RECORDS, type EvidenceRecord } from "../evidence/types";
import type { Award, Ledger, Reflection } from "../persistence/ledger";
import { LEDGER_BUDGET_BYTES, LEDGER_FORMAT, type CommitFailure, type LedgerRepository } from "../persistence/repository";
import {
  EnvelopeSchema,
  EXPORT_FORMAT,
  EXPORT_SCHEMA_VERSION,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_DEPTH,
  summarizeOutcome,
  type Envelope,
} from "./envelope";

/**
 * Importing a passport file (7.6, issue 119; P6-07-03, -04). Checks run
 * cheapest first, and each before anything trusts the file: size before
 * parsing, nesting and record count before validation, strict schemas, a
 * supported version and references within the file. The preview then says
 * what would change; the commit re-checks it against the ledger and the
 * evidence as they are then, and writes all of it or none.
 *
 * Imported evidence is relabelled imported and unverified, never overwrites
 * native evidence, and never counts toward an award. Imported awards are
 * historical (decision issue 383, items 1 and 2).
 */

export type Rejection =
  | { reason: "too-large" }
  | { reason: "not-json" }
  | { reason: "too-deep" }
  | { reason: "too-many-records" }
  | { reason: "not-a-passport" }
  | { reason: "unsupported-version"; version: unknown }
  | { reason: "malformed"; at: string }
  | { reason: "broken-reference"; at: string };

export type ParsedFile = {
  envelope: Envelope;
  /** Evidence records written in a record version this release can't read: left out, and listed. */
  unsupported: number;
};

/** A file shaped like JSON can still hold far more nodes than a real export; this bounds the walk. */
const MAX_NODES = 2_000_000;

/** Nesting depth (an object or array counts one level) and node count, without recursion. */
function withinBounds(value: unknown): "ok" | "too-deep" | "too-large" {
  const stack: [unknown, number][] = [[value, 0]];
  let nodes = 0;
  while (stack.length > 0) {
    const [node, depth] = stack.pop()!;
    if (++nodes > MAX_NODES) return "too-large";
    if (node === null || typeof node !== "object") continue;
    if (depth >= MAX_IMPORT_DEPTH) return "too-deep";
    for (const child of Array.isArray(node) ? node : Object.values(node)) stack.push([child, depth + 1]);
  }
  return "ok";
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

/** P6-07-03: reads and checks a file. Never throws, and never touches storage. */
export function readImportFile(bytes: Uint8Array): { ok: true; file: ParsedFile } | { ok: false; rejection: Rejection } {
  const reject = (rejection: Rejection) => ({ ok: false as const, rejection });
  if (bytes.byteLength > MAX_IMPORT_BYTES) return reject({ reason: "too-large" });
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return reject({ reason: "not-json" });
  }
  const bounds = withinBounds(value);
  if (bounds !== "ok") return reject({ reason: bounds });
  if (!isObject(value) || value.format !== EXPORT_FORMAT) return reject({ reason: "not-a-passport" });
  if (value.schemaVersion !== EXPORT_SCHEMA_VERSION) return reject({ reason: "unsupported-version", version: value.schemaVersion });
  if (!Array.isArray(value.evidence)) return reject({ reason: "malformed", at: "evidence" });
  if (value.evidence.length > MAX_EVIDENCE_RECORDS) return reject({ reason: "too-many-records" });

  // A record from a newer release is skipped and reported, not guessed at.
  const unsupportedRecord = (record: unknown) => isObject(record) && typeof record.schemaVersion === "number" && record.schemaVersion !== 1;
  const unsupported = value.evidence.filter(unsupportedRecord).length;
  const parsed = EnvelopeSchema.safeParse({ ...value, evidence: value.evidence.filter((record) => !unsupportedRecord(record)) });
  if (!parsed.success) return reject({ reason: "malformed", at: parsed.error.issues[0]?.path.join(".") || "file" });
  const envelope = parsed.data;

  const evidenceIds = new Set(envelope.evidence.map((record) => record.id));
  const awardIds = new Set(envelope.awards.map((award) => award.id));
  for (const [index, award] of envelope.awards.entries()) {
    // A skipped newer record leaves a gap no check can close: count it as redacted.
    if (unsupported === 0 && award.evidenceIds.some((id) => !evidenceIds.has(id))) return reject({ reason: "broken-reference", at: `awards.${index}.evidenceIds` });
    if (award.snapshot.relies.some((id) => !awardIds.has(id))) return reject({ reason: "broken-reference", at: `awards.${index}.snapshot.relies` });
  }
  return { ok: true, file: { envelope, unsupported } };
}

export type ImportPreview = {
  /** The ledger revision the preview was made against. */
  revision: number;
  evidence: { additions: EvidenceRecord[]; duplicates: string[]; conflicts: Quarantine[]; deleted: string[] };
  awards: { additions: Award[]; duplicates: string[]; conflicts: string[] };
  reflections: { additions: Reflection[]; duplicates: string[]; conflicts: string[] };
  unsupported: number;
  /** Whether the ledger, with the additions, stays inside its budget and limits. */
  fits: boolean;
  /** True if nothing would change. */
  empty: boolean;
};

const evidenceContent = (record: EvidenceRecord) =>
  stableJson({ source: record.source, outcome: record.outcome, observedAt: record.observedAt, warmUp: record.warmUp });

/** What an incoming record is compared with: the existing one, summarized if the file holds summaries. */
const comparable = (record: EvidenceRecord, details: boolean) => evidenceContent(details ? record : { ...record, outcome: summarizeOutcome(record.outcome) });

/** Two copies of one award agree if everything but their origin matches. */
const awardContent = (award: Award) => stableJson({ ...award, origin: "imported" });

/** The ledger an import would produce: additions appended, nothing replaced. */
function applied(ledger: Ledger, preview: Pick<ImportPreview, "evidence" | "awards" | "reflections">): Ledger {
  return {
    ...ledger,
    imported: [...ledger.imported, ...preview.evidence.additions],
    importedAwards: [...ledger.importedAwards, ...preview.awards.additions],
    reflections: [...ledger.reflections, ...preview.reflections.additions],
  };
}

/**
 * P6-07-03: what importing `file` would do, against the ledger and the
 * evidence the passport currently shows (`records`, from the index, with
 * its quarantined and suppressed ids). Pure.
 */
export function previewImport(
  ledger: Ledger,
  index: { records: readonly EvidenceRecord[]; quarantined: readonly Quarantine[]; suppressed: readonly string[] },
  { envelope, unsupported }: ParsedFile,
): ImportPreview {
  // The ledger's imported records count as known even where the index leaves them out.
  const known = new Map([...ledger.imported, ...index.records].map((record) => [record.id, record]));
  const quarantined = new Map(index.quarantined.map((each) => [each.id, each]));
  const deletedHere = new Set([...index.suppressed, ...ledger.suppressions.map((each) => each.evidenceId)]);
  const own = dedupe(envelope.evidence.map(relabelImported));

  const evidence: ImportPreview["evidence"] = { additions: [], duplicates: [...own.duplicates], conflicts: [...own.quarantined], deleted: [] };
  for (const record of own.records) {
    const current = known.get(record.id);
    if (deletedHere.has(record.id)) evidence.deleted.push(record.id);
    else if (quarantined.has(record.id)) evidence.conflicts.push({ id: record.id, candidates: [...quarantined.get(record.id)!.candidates, record] });
    else if (!current) evidence.additions.push(record);
    else if (comparable(current, envelope.contents.details) === evidenceContent(record)) evidence.duplicates.push(record.id);
    else evidence.conflicts.push({ id: record.id, candidates: [current, record] });
  }

  // Awards: a native award always stands; imported ones are compared with imported ones.
  const native = new Set(ledger.awards.map((award) => award.id));
  const importedAwards = new Map(ledger.importedAwards.map((award) => [award.id, award]));
  const awards: ImportPreview["awards"] = { additions: [], duplicates: [], conflicts: [] };
  for (const incoming of envelope.awards) {
    const award: Award = { ...incoming, origin: "imported" };
    const current = importedAwards.get(award.id);
    if (native.has(award.id)) awards.duplicates.push(award.id);
    else if (!current) {
      awards.additions.push(award);
      importedAwards.set(award.id, award);
    } else if (awardContent(current) === awardContent(award)) awards.duplicates.push(award.id);
    else awards.conflicts.push(award.id);
  }

  const reflectionsById = new Map(ledger.reflections.map((reflection) => [reflection.id, reflection]));
  const reflections: ImportPreview["reflections"] = { additions: [], duplicates: [], conflicts: [] };
  for (const reflection of envelope.reflections ?? []) {
    const current = reflectionsById.get(reflection.id);
    if (!current) {
      reflections.additions.push(reflection);
      reflectionsById.set(reflection.id, reflection);
    } else if (stableJson(current) === stableJson(reflection)) reflections.duplicates.push(reflection.id);
    else reflections.conflicts.push(reflection.id);
  }

  const next = applied(ledger, { evidence, awards, reflections });
  const valid = LEDGER_FORMAT.schema.safeParse({ ...next, revision: ledger.revision + 1 }).success;
  const fits = valid && new TextEncoder().encode(JSON.stringify(next)).length <= LEDGER_BUDGET_BYTES;
  const empty = evidence.additions.length + awards.additions.length + reflections.additions.length === 0;
  return { revision: ledger.revision, evidence, awards, reflections, unsupported, fits, empty };
}

/** What a preview would write, to tell whether it still holds. */
const summary = (preview: ImportPreview) =>
  stableJson({
    revision: preview.revision,
    evidence: preview.evidence.additions.map((record) => record.id),
    awards: preview.awards.additions.map((award) => award.id),
    reflections: preview.reflections.additions.map((reflection) => reflection.id),
  });

export type ImportResult = { ok: true; ledger: Ledger } | { ok: false; reason: CommitFailure | "nothing" };

/**
 * P6-07-04: commits a preview, all or nothing. The preview is recomputed
 * against the ledger and evidence as they are now; if the answer changed (a
 * stale preview), nothing is written and the learner previews again.
 */
export function commitImport(
  repository: LedgerRepository,
  index: Parameters<typeof previewImport>[1],
  file: ParsedFile,
  preview: ImportPreview,
): ImportResult {
  const ledger = repository.read();
  const fresh = previewImport(ledger, index, file);
  if (fresh.revision !== preview.revision || summary(fresh) !== summary(preview)) return { ok: false, reason: "stale" };
  if (fresh.empty) return { ok: false, reason: "nothing" };
  if (!fresh.fits) return { ok: false, reason: "budget" };
  const result = repository.commit(preview.revision, (current) => applied(current, fresh));
  return result.ok ? { ok: true, ledger: result.ledger } : { ok: false, reason: result.reason };
}
