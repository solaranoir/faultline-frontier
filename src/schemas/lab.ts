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

const assertionBase = {
  id: z.string().regex(/^[a-z0-9-]+$/),
  description: z.string().min(1),
  metric: z.string().min(1),
  comparison: z.enum(["<=", ">="]),
  value: z.number(),
  /** What the check takes for granted, said in the report beside its result. */
  assumptions: z.array(z.string().min(1)).default([]),
};

/**
 * An experimental assertion (7.4 ticket 105, RECORDS.md), judged on the run's
 * observed events only, never toward completion:
 * - safety: the metric holds after every event (a violation is a counterexample);
 * - liveness: the metric comes to hold by `withinMs`;
 * - performance: the metric holds at the end of a completed run that saw
 *   at least `minEvents` events.
 */
export const LabAssertionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("safety"), ...assertionBase }).strict(),
  z.object({ kind: z.literal("liveness"), ...assertionBase, withinMs: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal("performance"), ...assertionBase, minEvents: z.number().int().nonnegative().default(1) }).strict(),
]);

/**
 * An interactive lab: data only. The model is named by ID and version and
 * resolved against the engine's allowlist; nothing here is executed.
 */
const controlValues = z.record(z.string(), z.union([z.number(), z.string()]));

/** A fault the scenario plans before the run starts (the engine's FaultPolicy). */
export const LabFaultSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    type: z.string().min(1),
    target: z.string().min(1),
    atMs: z.number().int().nonnegative(),
    durationMs: z.number().int().positive().nullable(),
    params: controlValues.default({}),
  })
  .strict();

/**
 * A named starting point: the lab's controls with these overrides, plus a
 * fault plan. Every pilot has a baseline, a failure and a mitigation, and
 * each is pinned by a golden fixture (src/content/labs/pilots.test.ts).
 */
export const LabScenarioSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    role: z.enum(["baseline", "failure", "mitigation"]),
    label: z.string().min(1),
    description: z.string().min(1),
    controls: controlValues.default({}),
    faults: z.array(LabFaultSchema).max(8).default([]),
  })
  .strict();

export const LabSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    lessonSlug: z.string().min(1),
    /** Bumped when a change to the lab would change its runs; exported records name it. */
    version: z.number().int().positive().default(1),
    title: z.string().min(1),
    summary: z.string().min(1),
    model: z.object({ id: z.string().min(1), version: z.number().int().positive() }).strict(),
    seed: z.number().int().nonnegative(),
    durationMs: z.number().int().positive().max(600_000),
    initialControls: z.record(z.string(), z.union([z.number(), z.string()])).default({}),
    /** Faults planned for the first run and for "Reset to the lab's settings" (ticket 90). */
    initialFaults: z.array(LabFaultSchema).max(8).default([]),
    goals: z.array(LabGoalSchema).default([]),
    /** Metrics drawn as sparklines and read out on pause, step and finish. */
    highlights: z.array(z.string().min(1)).min(1).max(3),
    /** Things to try, shown beside the controls. */
    experiments: z.array(z.string().min(1)).default([]),
    /** Experimental assertions (ticket 105): reported, never counted toward completion. */
    assertions: z.array(LabAssertionSchema).max(20).default([]),
    scenarios: z.array(LabScenarioSchema).max(6).default([]),
  })
  .strict()
  .superRefine((lab, context) => {
    for (const assertion of lab.assertions) {
      if (assertion.kind === "liveness" && assertion.withinMs > lab.durationMs) {
        context.addIssue({ code: "custom", message: `assertion ${assertion.id} waits past the lab's horizon`, path: ["assertions"] });
      }
    }
    for (const fault of lab.initialFaults) {
      if (fault.atMs >= lab.durationMs) context.addIssue({ code: "custom", message: `initial fault ${fault.id} starts after the lab ends`, path: ["initialFaults"] });
    }
    const ids = new Set<string>();
    for (const scenario of lab.scenarios) {
      if (ids.has(scenario.id)) context.addIssue({ code: "custom", message: `scenario ${scenario.id} appears twice`, path: ["scenarios"] });
      ids.add(scenario.id);
      for (const fault of scenario.faults) {
        if (fault.atMs >= lab.durationMs) {
          context.addIssue({ code: "custom", message: `scenario ${scenario.id}: fault ${fault.id} starts after the lab ends`, path: ["scenarios"] });
        }
      }
    }
  });

export type Lab = z.infer<typeof LabSchema>;
/** A lab as written in content, before defaults are filled in by parsing. */
export type LabDefinition = z.input<typeof LabSchema>;
export type LabGoal = z.infer<typeof LabGoalSchema>;
export type LabAssertion = z.infer<typeof LabAssertionSchema>;
export type LabScenario = z.infer<typeof LabScenarioSchema>;
export type LabFaultDefinition = z.input<typeof LabFaultSchema>;
