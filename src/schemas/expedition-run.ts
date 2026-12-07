import { z } from "zod";

import { MAX_OUTPUT_CHARS, SubmissionVerdictSchema, TestOutcomeSchema } from "./code-runner";
import { MAX_EDITABLE_FILES, MAX_FILE_BYTES, MAX_WORKSPACE_BYTES, SAFE_PATH } from "./expedition";

/**
 * Expedition runs: docs/code-runner-contract.md §8. Mirror of the runner's
 * models.py; services/runner/contract/expedition-runs.json is checked against it.
 */
const bytes = (text: string) => new TextEncoder().encode(text).length;

export const ExpeditionRunRequestSchema = z
  .object({
    expeditionId: z.string().min(1).max(128),
    stageId: z.string().min(1).max(128),
    files: z
      .record(z.string().regex(SAFE_PATH), z.string().refine((text) => bytes(text) <= MAX_FILE_BYTES))
      .refine((files) => Object.keys(files).length <= MAX_EDITABLE_FILES, `at most ${MAX_EDITABLE_FILES} files`)
      .refine(
        (files) => Object.values(files).reduce((sum, text) => sum + bytes(text), 0) <= MAX_WORKSPACE_BYTES,
        `at most ${MAX_WORKSPACE_BYTES} bytes in all`
      ),
  })
  .strict();
export type ExpeditionRunRequest = z.infer<typeof ExpeditionRunRequestSchema>;

const RunTestSchema = z.discriminatedUnion("visibility", [
  z
    .object({
      testId: z.string().min(1),
      stageId: z.string().min(1),
      visibility: z.literal("public"),
      outcome: TestOutcomeSchema,
      durationMs: z.number().nonnegative(),
      message: z.string().max(MAX_OUTPUT_CHARS).optional(),
    })
    .strict(),
  // Outcome only: a hidden test never carries a message.
  z
    .object({
      testId: z.string().min(1),
      stageId: z.string().min(1),
      visibility: z.literal("hidden"),
      outcome: TestOutcomeSchema,
    })
    .strict(),
]);
export type ExpeditionRunTest = z.infer<typeof RunTestSchema>;

const Identity = {
  runId: z.string().uuid(),
  expeditionId: z.string().min(1),
  stageId: z.string().min(1),
  expeditionVersion: z.number().int().positive(),
  createdAt: z.string().datetime(),
};

const PendingRunSchema = z.object({ ...Identity, status: z.enum(["queued", "running"]) }).strict();

const CompletedRunSchema = z
  .object({
    ...Identity,
    status: z.literal("completed"),
    completedAt: z.string().datetime(),
    verdict: SubmissionVerdictSchema,
    tests: z.array(RunTestSchema),
    output: z
      .object({
        stdout: z.string().max(MAX_OUTPUT_CHARS),
        stderr: z.string().max(MAX_OUTPUT_CHARS),
        truncated: z.boolean(),
      })
      .strict(),
    message: z.string().max(MAX_OUTPUT_CHARS).optional(),
    limits: z.object({ timeLimitSeconds: z.number().positive(), memoryLimitMb: z.number().int().positive() }).strict(),
  })
  .strict()
  .refine((run) => run.verdict !== "accepted" || (run.tests.length > 0 && run.tests.every((t) => t.outcome === "passed")), {
    message: "accepted requires every test to pass",
  });

export const ExpeditionRunSchema = z.union([PendingRunSchema, CompletedRunSchema]);
export type ExpeditionRun = z.infer<typeof ExpeditionRunSchema>;
export type CompletedExpeditionRun = Extract<ExpeditionRun, { status: "completed" }>;
