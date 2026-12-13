import { z } from "zod";

import type { MetricValues, ControlValues } from "../model";
import type { RunRecord, Sample } from "../run";

/**
 * The 7.4 worker protocol (phase4-gate.md, CONTRACTS.md).
 *
 * Every command carries the run generation and a command id. The host
 * answers each command exactly once with an acknowledgement, `ok` with the
 * event ordinal it applied at, or an error with a reason. Stale, malformed
 * and illegal commands are rejected and never applied. Between
 * acknowledgements the host sends snapshots while a run is going.
 */

const controlValues = z.record(
  z.string().max(64),
  z.union([z.number().finite(), z.string().max(64)]),
);

/** A fault as data (src/engine/faults.ts). The run validates it against the model. */
export const FaultPolicySchema = z
  .object({
    id: z.string().min(1).max(48),
    type: z.string().min(1).max(48),
    target: z.string().min(1).max(48),
    atMs: z.number().int().nonnegative(),
    durationMs: z.number().int().positive().nullable(),
    params: controlValues,
  })
  .strict();

const base = {
  runGeneration: z.number().int().nonnegative(),
  commandId: z.string().min(1).max(64),
};

export const LabRunConfigSchema = z
  .object({
    modelId: z.string().min(1).max(64),
    modelVersion: z.number().int().positive(),
    seed: z.number().int().nonnegative().max(0xffffffff),
    durationMs: z.number().int().positive(),
    controls: controlValues,
    sampleEveryMs: z.number().int().positive().optional(),
    /** Faults scheduled before the run starts. */
    faults: z.array(FaultPolicySchema).max(30).optional(),
    /** The fault types this lab offers (lab-specific mutability). */
    allowedFaultTypes: z.array(z.string().min(1).max(48)).max(30).optional(),
    /** Tighter budgets than the defaults (tests). Never looser: the host rejects that. */
    budgets: z
      .object({
        maxProcessedEvents: z.number().int().positive(),
        maxPendingEvents: z.number().int().positive(),
        horizonMs: z.number().int().positive(),
        maxRetainedBytes: z.number().int().positive(),
      })
      .partial()
      .strict()
      .optional(),
  })
  .strict();

export type LabRunConfig = z.infer<typeof LabRunConfigSchema>;

export const CommandSchema = z.discriminatedUnion("type", [
  z
    .object({
      ...base,
      type: z.literal("initialize"),
      config: LabRunConfigSchema,
    })
    .strict(),
  /** Run to `untilMs` (or the end) in bounded batches, then pause. */
  z
    .object({
      ...base,
      type: z.literal("run"),
      untilMs: z.number().int().nonnegative().optional(),
    })
    .strict(),
  z.object({ ...base, type: z.literal("pause") }).strict(),
  /** Process exactly one event. */
  z.object({ ...base, type: z.literal("step") }).strict(),
  /**
   * A runtime change at the next event boundary, recorded for replay: new
   * control values, or a fault the model allows at runtime.
   */
  z
    .object({
      ...base,
      type: z.literal("inject"),
      change: z.discriminatedUnion("kind", [
        z
          .object({ kind: z.literal("controls"), controls: controlValues })
          .strict(),
        z
          .object({ kind: z.literal("fault"), fault: FaultPolicySchema })
          .strict(),
      ]),
    })
    .strict(),
  z.object({ ...base, type: z.literal("inspect") }).strict(),
  z.object({ ...base, type: z.literal("cancel") }).strict(),
  z.object({ ...base, type: z.literal("export") }).strict(),
]);

export type Command = z.infer<typeof CommandSchema>;
export type CommandType = Command["type"] | "reset";

/** The host's lifecycle (ENGINE.md): idle → ready → running ↔ paused → terminal. */
export type HostStatus =
  | "idle"
  | "ready"
  | "running"
  | "paused"
  | "completed"
  | "cancelled"
  | "budget-exhausted"
  | "error";

export const TERMINAL_STATUSES: ReadonlySet<HostStatus> = new Set([
  "completed",
  "cancelled",
  "budget-exhausted",
  "error",
]);

/** An immutable view of the run: what React renders. */
export type RunSnapshot = {
  status: HostStatus;
  nowMs: number;
  /** Events processed so far: the boundary commands apply at. */
  eventOrdinal: number;
  pendingEvents: number;
  metrics: MetricValues;
  samples: Sample[];
  applied: ControlValues;
  error: string | null;
  record: RunRecord;
};

export type RejectReason =
  | "malformed"
  | "stale-generation"
  | "illegal"
  | "invalid"
  | "watchdog"
  | "terminated";

export type Acknowledgement =
  | {
      kind: "ack";
      runGeneration: number;
      commandId: string;
      ok: true;
      eventOrdinal: number;
      snapshot?: RunSnapshot;
    }
  | {
      kind: "ack";
      runGeneration: number;
      /** Null only when the message was too malformed to carry one. */
      commandId: string | null;
      ok: false;
      reason: RejectReason;
      message: string;
    };

/** Progress while running, and the stop when a run reaches its target or ends. */
export type SnapshotMessage = {
  kind: "snapshot";
  runGeneration: number;
  snapshot: RunSnapshot;
};

export type HostMessage = Acknowledgement | SnapshotMessage;
