import { z } from "zod";

import { canonicalId } from "../evidence/identity";
import type { EvidenceRecord } from "../evidence/types";

/**
 * The passport's own ledger (7.6, issue 117): the little the passport must
 * store itself. Evidence is derived from progress (decision issue 365,
 * item 2), so the ledger holds only award records, reflections and the
 * suppression tombstones that hide deleted evidence. It lives in one
 * `localStorage` key (decision issue 365, item 3); see `repository.ts`.
 *
 * Local records are not tamper-proof, and nothing here claims otherwise.
 */

export const LEDGER_SCHEMA_VERSION = 1;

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

/**
 * An award, recorded once per definition version (DESIGN-FREEZE 19, 23): a
 * snapshot of the evidence it was earned with. A later deletion marks it
 * affected and redacts the reference; it never disappears silently.
 */
export const AwardSchema = z
  .object({
    /** `definitionId@version`: the ledger's unique award key. */
    id: Id,
    definitionId: z.string().min(1).max(128),
    version: z.number().int().positive(),
    /** The definition's SHA-256 digest when it was earned (decision issue 365, item 6). */
    digest: z.string().regex(/^[a-f0-9]{64}$/),
    recordedAt: Time,
    evidenceIds: z.array(Id).max(10_000),
    affected: z.boolean(),
    /** How many evidence references were redacted after deletions. */
    redacted: z.number().int().nonnegative(),
    origin: z.enum(["native", "imported"]),
  })
  .strict()
  .refine((award) => award.id === awardId(award.definitionId, award.version), "an award's id is definitionId@version");

/** Hides one derived evidence record without touching the progress it came from. */
export const SuppressionSchema = z.object({ evidenceId: Id, at: Time }).strict();

const unique = <T>(items: T[], key: (item: T) => string) => new Set(items.map(key)).size === items.length;

export const LedgerSchema = z
  .object({
    schemaVersion: z.literal(LEDGER_SCHEMA_VERSION),
    /** Bumped by every commit: a commit names the revision it read (compare-and-swap). */
    revision: z.number().int().nonnegative(),
    awards: z.array(AwardSchema).max(1_000),
    reflections: z.array(ReflectionSchema).max(500),
    suppressions: z.array(SuppressionSchema).max(10_000),
  })
  .strict()
  .refine((ledger) => unique(ledger.awards, (award) => award.id), "one award per definition version")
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
});

export const awardId = (definitionId: string, version: number) => `${definitionId}@${version}`;

/** Records an award; recording the same definition version again changes nothing (idempotent). */
export function recordAward(ledger: Ledger, award: Omit<Award, "id" | "affected" | "redacted">): Ledger {
  const id = awardId(award.definitionId, award.version);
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
 * P6-04-12: deletes one piece of evidence. A reflection's text is removed. A
 * derived record gets a suppression tombstone instead, since its source is
 * progress, which the passport never writes. Either way, every award that
 * cited it is marked affected and the reference is redacted.
 */
export function deleteEvidence(ledger: Ledger, evidenceId: string, at: string): Ledger {
  const reflection = ledger.reflections.find((each) => reflectionEvidenceId(each.id) === evidenceId);
  const reflections = reflection ? ledger.reflections.filter((each) => each !== reflection) : ledger.reflections;
  const suppressed = reflection || ledger.suppressions.some((each) => each.evidenceId === evidenceId);
  const suppressions = suppressed ? ledger.suppressions : [...ledger.suppressions, { evidenceId, at }];
  const awards = ledger.awards.map((award) =>
    award.evidenceIds.includes(evidenceId)
      ? {
          ...award,
          affected: true,
          evidenceIds: award.evidenceIds.filter((id) => id !== evidenceId),
          redacted: award.redacted + 1,
        }
      : award,
  );
  return { ...ledger, reflections, suppressions, awards };
}

/** P6-04-13: what a reset says, since derived evidence comes back from progress. */
export const RESET_EXPLANATION =
  "Resetting the passport clears its awards, reflections and hidden evidence in this browser. Evidence from your lessons, quizzes, challenges, labs and expeditions comes from your saved progress, so it will appear again; to remove that too, delete your progress in the Marshal's Log.";
