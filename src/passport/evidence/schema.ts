import { z } from "zod";

import { canonicalId } from "./identity";
import type { EvidenceRecord } from "./types";

/**
 * A strict schema for one evidence record (7.6, issue 119), for records that
 * arrive from outside: an imported file, or the ledger's own imported list.
 * Derived records are built by the adapters and never parsed. Unknown fields
 * are refused, every string is bounded, and the id must be the canonical id
 * of the source it names.
 */

const Text = (max: number) => z.string().min(1).max(max);
const Key = Text(256);
const Time = z.string().datetime();

const SourceSchema = z
  .object({
    kind: z.enum(["lesson", "simulation", "quiz", "challenge", "lab-run", "lab-comparison", "expedition-run", "reflection"]),
    id: Key,
    version: Key.optional(),
    attempt: Key.optional(),
  })
  .strict();

const ItemOutcome = z.enum(["passed", "failed"]);
const GoalOutcome = z.enum(["met", "not-met", "no-data", "not-evaluated"]);
const AssertionOutcome = z.enum(["not-evaluated", "failed", "passed", "inconclusive"]);

/** Records hold a few hundred keys at most; this bounds a hostile file's maps. */
const boundedRecord = <T extends z.ZodTypeAny>(value: T) =>
  z.record(Key, value).refine((map) => Object.keys(map).length <= 500, "too many entries");

const OutcomeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("completion") }).strict(),
  z
    .object({
      kind: z.literal("assessment"),
      passed: z.boolean(),
      score: z.number().finite().min(0).max(100).optional(),
      items: boundedRecord(ItemOutcome).optional(),
      stage: Key.optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("experiment"),
      labId: Key,
      termination: z.enum(["completed", "budget-exhausted", "error"]),
      seed: z.number().int().safe().optional(),
      controls: boundedRecord(z.union([z.number().finite(), z.string().max(256)])).optional(),
      goals: boundedRecord(GoalOutcome),
      assertions: boundedRecord(AssertionOutcome).optional(),
      workload: Key.optional(),
    })
    .strict(),
  z.object({ kind: z.literal("comparison"), labId: Key, before: Text(512), after: Text(512) }).strict(),
  z.object({ kind: z.literal("reflection"), text: Text(20_000), about: Text(512).optional() }).strict(),
]);

export const EvidenceRecordSchema: z.ZodType<EvidenceRecord> = z
  .object({
    id: Text(1_100),
    schemaVersion: z.literal(1),
    source: SourceSchema,
    origin: z.enum(["native", "imported", "reflection"]),
    verification: z.enum(["recorded-completion", "automated-assessment", "experiment-replay", "self-report"]),
    integrity: z.enum(["validated", "unverified", "invalidated", "unavailable"]),
    observedAt: Time.optional(),
    recordedAt: Time,
    outcome: OutcomeSchema,
    warmUp: z.literal(true).optional(),
  })
  .strict()
  .refine((record) => record.id === canonicalId(record.source), "an evidence id is its source's canonical id")
  .refine((record) => (record.source.kind === "reflection") === (record.outcome.kind === "reflection"), "a reflection's source and outcome agree");
