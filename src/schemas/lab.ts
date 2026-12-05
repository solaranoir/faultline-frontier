import { z } from "zod";

/** A threshold the learner tries to meet, judged at the end of the run. */
export const LabGoalSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    description: z.string().min(1),
    metric: z.string().min(1),
    comparison: z.enum(["<=", ">="]),
    value: z.number(),
  })
  .strict();

/**
 * An interactive lab: data only. The model is named by ID and version and
 * resolved against the engine's allowlist; nothing here is executed.
 */
export const LabSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    lessonSlug: z.string().min(1),
    title: z.string().min(1),
    summary: z.string().min(1),
    model: z.object({ id: z.string().min(1), version: z.number().int().positive() }).strict(),
    seed: z.number().int().nonnegative(),
    durationMs: z.number().int().positive().max(600_000),
    initialControls: z.record(z.string(), z.union([z.number(), z.string()])).default({}),
    goals: z.array(LabGoalSchema).default([]),
    /** Metrics drawn as sparklines and read out on pause, step and finish. */
    highlights: z.array(z.string().min(1)).min(1).max(3),
    /** Things to try, shown beside the controls. */
    experiments: z.array(z.string().min(1)).default([]),
  })
  .strict();

export type Lab = z.infer<typeof LabSchema>;
export type LabGoal = z.infer<typeof LabGoalSchema>;
