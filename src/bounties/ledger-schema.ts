import { z } from "zod";

import { RANDOM_ALGORITHM } from "../engine/random";
import { BOUNTY_RANKS, BountyKindSchema, BountyRankSchema } from "../schemas/bounty";

/**
 * The bounty assignment ledger (ADR 0003 §7, #138). Stored under its own
 * versioned key, separate from progress, and exported as-is for Phase 5.
 */

export const LEDGER_VERSION = 1;

/** Most recent assignments kept as rows; older ones are compacted (§8). */
export const MAX_LEDGER_ASSIGNMENTS = 366;

/** Days after the assigned date in which an expired bounty can be claimed late (§5). */
export const LATE_CLAIM_DAYS = 7;

const LocalDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const AssignmentStatusSchema = z.enum(["assigned", "claimed", "claimed-late", "expired"]);
export type AssignmentStatus = z.infer<typeof AssignmentStatusSchema>;

/** Kept on every row so history stays readable after a bounty is retired. */
export const AssignmentSnapshotSchema = z
  .object({
    title: z.string().min(1),
    kind: BountyKindSchema,
    ref: z.string().min(1),
    rank: BountyRankSchema,
    reward: z.object({ title: z.string().min(1), points: z.number().int().nonnegative() }).strict(),
  })
  .strict();
export type AssignmentSnapshot = z.infer<typeof AssignmentSnapshotSchema>;

export const EvidenceRefSchema = z
  .object({
    kind: BountyKindSchema,
    ref: z.string().min(1),
    completedAt: z.string().datetime(),
  })
  .strict();
export type EvidenceRef = z.infer<typeof EvidenceRefSchema>;

/**
 * Why the scheduler picked this bounty ("Why this bounty?"), fixed at
 * assignment because its inputs change later. The lessons that made it
 * assignable are the bounty's `requires`, read from the catalog.
 */
export const AssignmentReasonSchema = z
  .object({
    code: z.enum(["fresh-at-rank", "familiar-at-rank", "fresh-lower-rank", "familiar-lower-rank", "first-code"]),
    rank: BountyRankSchema,
    tierSize: z.number().int().positive(),
  })
  .strict();
export type AssignmentReason = z.infer<typeof AssignmentReasonSchema>;

export const AssignmentSchema = z
  .object({
    localDate: LocalDateSchema,
    timeZone: z.string().min(1),
    bountyId: z.string().min(1),
    catalogVersion: z.number().int().positive(),
    assignedAt: z.string().datetime(),
    snapshot: AssignmentSnapshotSchema,
    reason: AssignmentReasonSchema.optional(),
    status: AssignmentStatusSchema,
    claimedAt: z.string().datetime().optional(),
    evidenceRef: EvidenceRefSchema.optional(),
  })
  .strict();
export type Assignment = z.infer<typeof AssignmentSchema>;

export const ArchivedTotalsSchema = z
  .object({
    claimed: z.number().int().nonnegative(),
    claimedLate: z.number().int().nonnegative(),
    expired: z.number().int().nonnegative(),
    points: z.number().int().nonnegative(),
  })
  .strict();
export type ArchivedTotals = z.infer<typeof ArchivedTotalsSchema>;

export const LedgerSchema = z
  .object({
    version: z.literal(LEDGER_VERSION),
    learnerSeed: z.number().int().min(0).max(0xffffffff),
    algorithm: z.literal(RANDOM_ALGORITHM),
    assignments: z.array(AssignmentSchema),
    archived: z
      .object({
        greenhorn: ArchivedTotalsSchema,
        deputy: ArchivedTotalsSchema,
        marshal: ArchivedTotalsSchema,
      })
      .strict(),
  })
  .strict()
  .refine((ledger) => new Set(ledger.assignments.map((a) => a.localDate)).size === ledger.assignments.length, {
    message: "localDate must be unique",
    path: ["assignments"],
  });
export type Ledger = z.infer<typeof LedgerSchema>;

export const EMPTY_TOTALS: ArchivedTotals = { claimed: 0, claimedLate: 0, expired: 0, points: 0 };

export function createLedger(learnerSeed: number): Ledger {
  return {
    version: LEDGER_VERSION,
    learnerSeed,
    algorithm: RANDOM_ALGORITHM,
    assignments: [],
    archived: Object.fromEntries(BOUNTY_RANKS.map((rank) => [rank, { ...EMPTY_TOTALS }])) as Ledger["archived"],
  };
}
