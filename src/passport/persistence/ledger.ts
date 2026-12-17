import { z } from "zod";

import { LEVELS, type Level } from "../definitions/types";
import { canonicalId } from "../evidence/identity";
import { EvidenceRecordSchema } from "../evidence/schema";
import { MAX_EVIDENCE_RECORDS, type EvidenceRecord } from "../evidence/types";

/**
 * The passport's own ledger (7.6, issue 117): the little the passport must
 * store itself. Evidence is derived from progress (decision issue 365,
 * item 2), so the ledger holds only award records, reflections and the
 * suppression tombstones that hide deleted evidence, plus what an import
 * brought in (schema 2, decision issue 383, items 1 and 2). It lives in one
 * `localStorage` key (decision issue 365, item 3); see `repository.ts`.
 *
 * Local records are not tamper-proof, and nothing here claims otherwise.
 */

export const LEDGER_SCHEMA_VERSION = 2;

/** Kit budget (DESIGN-FREEZE, Scope): characters in one reflection. */
export const MAX_REFLECTION_CHARS = 20_000;

const Id = z.string().min(1).max(512);
const Time = z.string().datetime();

export const ReflectionSchema = z
  .object({
    id: z.string().uuid(),
    text: z.string().max(MAX_REFLECTION_CHARS).refine((text) => text.trim().length > 0, "a reflection can't be empty"),
    /** What it reflects on: a competency, qualification or evidence id. */
    about: Id.optional(),
    createdAt: Time,
    updatedAt: Time.optional(),
  })
  .strict();

/** A rule's outcome when the award was earned (issue 118's four outcomes). */
const RuleStatus = z.enum(["satisfied", "unsatisfied", "insufficient-evidence", "not-applicable"]);

/**
 * What the award was earned with (REQUIREMENT-EVALUATOR: "evaluation
 * snapshot"): each rule's outcome by rule id, and the other awards it relied
 * on, such as the competency levels a qualification requires. Compact on
 * purpose: the evidence it cites is `evidenceIds`.
 */
export const SnapshotSchema = z
  .object({
    rules: z.record(z.string().min(1).max(256), RuleStatus),
    relies: z.array(Id).max(100),
  })
  .strict();

/**
 * An award, recorded once per definition version, and for a competency once
 * per level (DESIGN-FREEZE 19, 23): a snapshot of the evidence it was earned
 * with. A later deletion marks it affected and redacts the reference; it
 * never disappears silently, and it never expires.
 */
export const AwardSchema = z
  .object({
    /** `definitionId@version`, plus `/level` for a competency: the ledger's unique award key. */
    id: Id,
    /** A competency level, a qualification, a territory stamp or a route seal (issue 91). */
    kind: z.enum(["competency", "qualification", "stamp", "seal"]),
    definitionId: z.string().min(1).max(128),
    version: z.number().int().positive(),
    /** A competency endorsement's level; absent for a qualification. */
    level: z.enum(LEVELS).optional(),
    /** The definition's SHA-256 digest when it was earned (decision issue 365, item 6). */
    digest: z.string().regex(/^[a-f0-9]{64}$/),
    recordedAt: Time,
    evidenceIds: z.array(Id).max(10_000),
    snapshot: SnapshotSchema,
    affected: z.boolean(),
    /** How many evidence references were redacted after deletions. */
    redacted: z.number().int().nonnegative(),
    origin: z.enum(["native", "imported"]),
  })
  .strict()
  .refine((award) => (award.kind === "competency") === (award.level !== undefined), "a level exactly when it is a competency")
  .refine((award) => award.id === awardId(award.definitionId, award.version, award.level), "an award's id is definitionId@version[/level]");

/** Hides one derived evidence record without touching the progress it came from. */
export const SuppressionSchema = z.object({ evidenceId: Id, at: Time }).strict();

const unique = <T>(items: T[], key: (item: T) => string) => new Set(items.map(key)).size === items.length;

/** Imported evidence: relabelled imported and unverified, so it never counts toward an award. */
const ImportedEvidenceSchema = EvidenceRecordSchema.refine(
  (record) => record.origin !== "native" && record.integrity === "unverified",
  "imported evidence is never native or verified",
);

/** An imported award: historical, never relied on, never blocking a native one (decision issue 383, item 2). */
const ImportedAwardSchema = AwardSchema.refine((award) => award.origin === "imported", "an imported award says so");

export const LedgerSchema = z
  .object({
    schemaVersion: z.literal(LEDGER_SCHEMA_VERSION),
    /** Bumped by every commit: a commit names the revision it read (compare-and-swap). */
    revision: z.number().int().nonnegative(),
    /** Awards recorded in this browser: origin native. */
    awards: z.array(AwardSchema).max(1_000),
    reflections: z.array(ReflectionSchema).max(500),
    suppressions: z.array(SuppressionSchema).max(10_000),
    /** Evidence from imported files (schema 2). */
    imported: z.array(ImportedEvidenceSchema).max(MAX_EVIDENCE_RECORDS),
    /** Awards from imported files (schema 2), kept apart from the native list. */
    importedAwards: z.array(ImportedAwardSchema).max(1_000),
  })
  .strict()
  .refine((ledger) => unique(ledger.awards, (award) => award.id), "one award per definition version")
  .refine((ledger) => ledger.awards.every((award) => award.origin === "native"), "awards recorded here are native")
  .refine((ledger) => unique(ledger.imported, (record) => record.id), "one imported record per evidence id")
  .refine((ledger) => unique(ledger.importedAwards, (award) => award.id), "one imported award per definition version")
  .refine((ledger) => unique(ledger.reflections, (reflection) => reflection.id), "reflection ids are unique")
  .refine((ledger) => unique(ledger.suppressions, (suppression) => suppression.evidenceId), "one suppression per evidence id");

export type Reflection = z.infer<typeof ReflectionSchema>;
export type Award = z.infer<typeof AwardSchema>;
export type Suppression = z.infer<typeof SuppressionSchema>;
export type Ledger = z.infer<typeof LedgerSchema>;

export const emptyLedger = (): Ledger => ({
  schemaVersion: LEDGER_SCHEMA_VERSION,
  revision: 0,
  awards: [],
  reflections: [],
  suppressions: [],
  imported: [],
  importedAwards: [],
});

export const awardId = (definitionId: string, version: number, level?: Level) =>
  level === undefined ? `${definitionId}@${version}` : `${definitionId}@${version}/${level}`;

/** Records an award; recording the same definition version again changes nothing (idempotent). */
export function recordAward(ledger: Ledger, award: Omit<Award, "id" | "affected" | "redacted">): Ledger {
  const id = awardId(award.definitionId, award.version, award.level);
  if (ledger.awards.some((existing) => existing.id === id)) return ledger;
  return { ...ledger, awards: [...ledger.awards, { ...award, id, affected: false, redacted: 0 }] };
}

/** P6-04-06: a reflection's evidence id. */
export const reflectionEvidenceId = (reflectionId: string) => canonicalId({ kind: "reflection", id: reflectionId });

/** Adds a reflection. Its text is the learner's own; it never satisfies a verified rule. */
export function addReflection(ledger: Ledger, reflection: Reflection): Ledger {
  return { ...ledger, reflections: [...ledger.reflections, ReflectionSchema.parse(reflection)] };
}

/** Reflections as evidence: origin `reflection`, a self-report, unverified. */
export function reflectionEvidence(ledger: Ledger): EvidenceRecord[] {
  return ledger.reflections.map((reflection) => ({
    id: reflectionEvidenceId(reflection.id),
    schemaVersion: 1,
    source: { kind: "reflection", id: reflection.id },
    origin: "reflection",
    verification: "self-report",
    integrity: "unverified",
    recordedAt: reflection.updatedAt ?? reflection.createdAt,
    outcome: { kind: "reflection", text: reflection.text, ...(reflection.about ? { about: reflection.about } : {}) },
  }));
}

/**
 * P6-04-12: deletes one piece of evidence. A reflection's text, or an
 * imported record, is removed. A derived record gets a suppression tombstone
 * instead, since its source is progress, which the passport never writes.
 * Either way, every award that cited it is marked affected and the reference
 * is redacted.
 */
export function deleteEvidence(ledger: Ledger, evidenceId: string, at: string): Ledger {
  const reflection = ledger.reflections.find((each) => reflectionEvidenceId(each.id) === evidenceId);
  const reflections = reflection ? ledger.reflections.filter((each) => each !== reflection) : ledger.reflections;
  const wasImported = ledger.imported.some((record) => record.id === evidenceId);
  const imported = wasImported ? ledger.imported.filter((record) => record.id !== evidenceId) : ledger.imported;
  const suppressed = reflection || wasImported || ledger.suppressions.some((each) => each.evidenceId === evidenceId);
  const suppressions = suppressed ? ledger.suppressions : [...ledger.suppressions, { evidenceId, at }];
  const redact = (award: Award): Award =>
    award.evidenceIds.includes(evidenceId)
      ? { ...award, affected: true, evidenceIds: award.evidenceIds.filter((id) => id !== evidenceId), redacted: award.redacted + 1 }
      : award;
  return {
    ...ledger,
    reflections,
    imported,
    suppressions,
    awards: propagateAffected(ledger.awards.map(redact)),
    importedAwards: propagateAffected(ledger.importedAwards.map(redact)),
  };
}

/** An award that relied on an affected award (a qualification on a competency level) is affected too. */
export function propagateAffected(awards: Award[]): Award[] {
  let current = awards;
  for (;;) {
    const affected = new Set(current.filter((award) => award.affected).map((award) => award.id));
    const next = current.map((award) => (!award.affected && award.snapshot.relies.some((id) => affected.has(id)) ? { ...award, affected: true } : award));
    if (next.every((award, index) => award === current[index])) return current;
    current = next;
  }
}

/** P6-04-13: what a reset says, since derived evidence comes back from progress. */
export const RESET_EXPLANATION =
  "Resetting the passport clears its awards, reflections, imported records and hidden evidence in this browser. Evidence from your lessons, quizzes, challenges, labs and expeditions comes from your saved progress, so it will appear again; to remove that too, delete your progress in the Marshal's Log.";
