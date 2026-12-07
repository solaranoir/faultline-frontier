import { z } from "zod";

/**
 * Bounty Board catalog entries (ADR 0003). A bounty points at one existing
 * activity whose completion the app can verify; it carries no prose of its
 * own beyond the reward title, so lesson content is never duplicated.
 */

export const BOUNTY_RANKS = ["greenhorn", "deputy", "marshal"] as const;
export const BountyRankSchema = z.enum(BOUNTY_RANKS);
export type BountyRank = z.infer<typeof BountyRankSchema>;

export const BOUNTY_KINDS = ["challenge", "lab", "quiz"] as const;
export const BountyKindSchema = z.enum(BOUNTY_KINDS);
export type BountyKind = z.infer<typeof BountyKindSchema>;

/** Fixed point value per rank (ADR 0003 §6). Points never feed rank. */
export const REWARD_POINTS: Record<BountyRank, number> = {
  greenhorn: 10,
  deputy: 25,
  marshal: 50,
};

const SlugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const BountySchema = z
  .object({
    /** Stable: `bounty.<kind>.<ref>`. Never reuse an ID for other work. */
    id: z.string().min(1),
    kind: BountyKindSchema,
    /** The lesson slug whose activity this bounty points at. */
    ref: SlugSchema,
    rank: BountyRankSchema,
    /** Lessons that must be completed before the bounty can be assigned. */
    requires: z.array(SlugSchema).default([]),
    reward: z.object({ title: z.string().min(1).max(32) }).strict(),
    /** Inactive bounties are never assigned but stay readable in history. */
    active: z.boolean().default(true),
  })
  .strict()
  .refine((bounty) => bounty.id === `bounty.${bounty.kind}.${bounty.ref}`, {
    message: "id must be bounty.<kind>.<ref>",
    path: ["id"],
  })
  .refine((bounty) => new Set(bounty.requires).size === bounty.requires.length, {
    message: "requires must not repeat a lesson",
    path: ["requires"],
  });

export type Bounty = z.infer<typeof BountySchema>;
export type BountyInput = z.input<typeof BountySchema>;
