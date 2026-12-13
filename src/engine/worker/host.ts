import { getModel } from "../registry";
import { SimulationRun } from "../run";
import { DEFAULT_BUDGETS, type Budgets } from "../scheduler";
import {
  CommandSchema,
  TERMINAL_STATUSES,
  type Command,
  type HostMessage,
  type HostStatus,
  type RejectReason,
  type RunSnapshot,
} from "./protocol";

/** Events per batch before the host yields, so pause and cancel get through. */
export const RUN_BATCH_EVENTS = 2_000;

type Yield = (continueRun: () => void) => void;

class Rejection extends Error {
  readonly reason: RejectReason;

  constructor(reason: RejectReason, message: string) {
    super(message);
    this.reason = reason;
  }
}

function field(raw: unknown, key: string): unknown {
  return typeof raw === "object" && raw !== null
    ? (raw as Record<string, unknown>)[key]
    : undefined;
}

/**
 * Owns one generation's run and answers the worker protocol. It runs inside
 * the Web Worker in the browser and in-process in tests; either way it sees
 * only messages, never React.
 *
 * Each well-formed command gets exactly one acknowledgement. Commands apply
 * between events: JavaScript runs one task at a time, and a batch never
 * stops mid-event, so whenever a command is handled the run is at an event
 * boundary.
 */
export class EngineHost {
  private status: HostStatus = "idle";
  private run: SimulationRun | null = null;
  private generation: number | null = null;
  private target: number | null = null;
  private loopQueued = false;
  private terminated = false;

  private readonly post: (message: HostMessage) => void;
  private readonly yieldTo: Yield;
  private readonly batchEvents: number;

  constructor(
    post: (message: HostMessage) => void,
    yieldTo: Yield = (continueRun) => setTimeout(continueRun, 0),
    batchEvents = RUN_BATCH_EVENTS,
  ) {
    this.post = post;
    this.yieldTo = yieldTo;
    this.batchEvents = batchEvents;
  }

  /** Stop for good: no more batches or messages (reset and the watchdog). */
  terminate(): void {
    this.terminated = true;
  }

  receive(raw: unknown): void {
    if (this.terminated) return;

    const parsed = CommandSchema.safeParse(raw);
    if (!parsed.success) {
      const commandId = field(raw, "commandId");
      const runGeneration = field(raw, "runGeneration");
      this.reject(
        typeof runGeneration === "number"
          ? runGeneration
          : (this.generation ?? -1),
        typeof commandId === "string" ? commandId : null,
        "malformed",
        parsed.error.issues[0]?.message ?? "malformed command",
      );
      return;
    }

    const command = parsed.data;
    this.generation ??= command.runGeneration;
    if (command.runGeneration !== this.generation) {
      this.reject(
        command.runGeneration,
        command.commandId,
        "stale-generation",
        "this run has been reset",
      );
      return;
    }

    try {
      this.handle(command);
    } catch (error) {
      if (error instanceof Rejection) {
        this.reject(
          command.runGeneration,
          command.commandId,
          error.reason,
          error.message,
        );
      } else {
        this.reject(
          command.runGeneration,
          command.commandId,
          "invalid",
          error instanceof Error ? error.message : String(error),
        );
      }
    }
  }

  private handle(command: Command): void {
    switch (command.type) {
      case "initialize": {
        if (this.status !== "idle") {
          throw new Rejection(
            "illegal",
            "one run per generation: reset before starting another",
          );
        }
        const { config } = command;
        const model = getModel(config.modelId, config.modelVersion);
        const budgets = { ...DEFAULT_BUDGETS, ...config.budgets };
        for (const key of Object.keys(DEFAULT_BUDGETS) as (keyof Budgets)[]) {
          if (budgets[key] > DEFAULT_BUDGETS[key]) {
            throw new Rejection(
              "invalid",
              `${key} can't exceed the default budget`,
            );
          }
        }
        this.run = new SimulationRun(model, {
          seed: config.seed,
          durationMs: config.durationMs,
          controls: config.controls,
          sampleEveryMs: config.sampleEveryMs,
          budgets,
          faults: config.faults,
          allowedFaultTypes: config.allowedFaultTypes,
        });
        this.status = "ready";
        this.acknowledge(command, true);
        return;
      }

      case "run": {
        const run = this.requireRun(["ready", "running", "paused"]);
        this.target = Math.min(
          command.untilMs ?? run.options.durationMs,
          run.options.durationMs,
        );
        this.status = "running";
        this.acknowledge(command, false);
        this.queueBatch();
        return;
      }

      case "pause": {
        this.requireRun(["ready", "running", "paused"]);
        if (this.status === "running") this.status = "paused";
        this.target = null;
        this.acknowledge(command, true);
        return;
      }

      case "step": {
        const run = this.requireRun(["ready", "paused"]);
        run.step();
        this.status = run.finished ? run.status : "paused";
        this.acknowledge(command, true);
        return;
      }

      case "inject": {
        const run = this.requireRun(["ready", "running", "paused"]);
        if (command.change.kind === "controls")
          run.setControls(command.change.controls);
        else run.injectFault(command.change.fault);
        if (run.finished) this.status = run.status;
        this.acknowledge(command, true);
        return;
      }

      case "cancel": {
        const run = this.requireRun(["ready", "running", "paused"]);
        run.cancel();
        this.status = "cancelled";
        this.target = null;
        this.acknowledge(command, true);
        return;
      }

      case "inspect":
      case "export": {
        this.acknowledge(command, this.run !== null);
        return;
      }
    }
  }

  private requireRun(allowed: HostStatus[]): SimulationRun {
    if (!this.run || !allowed.includes(this.status)) {
      throw new Rejection(
        "illegal",
        `not allowed while the run is ${this.status}`,
      );
    }
    return this.run;
  }

  private queueBatch(): void {
    if (this.loopQueued) return;
    this.loopQueued = true;
    this.yieldTo(() => this.runBatch());
  }

  /** One bounded batch, then a snapshot, then yield (or stop). */
  private runBatch(): void {
    this.loopQueued = false;
    const run = this.run;
    if (
      this.terminated ||
      !run ||
      this.status !== "running" ||
      this.target === null
    )
      return;

    const reached = run.advanceTo(this.target, this.batchEvents);
    if (run.finished) {
      this.status = run.status;
      this.target = null;
    } else if (reached) {
      this.status = "paused";
      this.target = null;
    }
    this.post({
      kind: "snapshot",
      runGeneration: this.generation!,
      snapshot: this.snapshot(),
    });
    if (this.status === "running") this.queueBatch();
  }

  private acknowledge(command: Command, withSnapshot: boolean): void {
    this.post({
      kind: "ack",
      runGeneration: command.runGeneration,
      commandId: command.commandId,
      ok: true,
      eventOrdinal: this.run?.scheduler.processed ?? 0,
      ...(withSnapshot && this.run ? { snapshot: this.snapshot() } : {}),
    });
  }

  private reject(
    runGeneration: number,
    commandId: string | null,
    reason: RejectReason,
    message: string,
  ): void {
    this.post({
      kind: "ack",
      runGeneration,
      commandId,
      ok: false,
      reason,
      message,
    });
  }

  private snapshot(): RunSnapshot {
    const run = this.run!;
    const record = run.record();
    return {
      status: this.status,
      nowMs: run.now,
      eventOrdinal: run.scheduler.processed,
      pendingEvents: run.scheduler.pending,
      metrics: run.metrics(),
      samples: [...run.samples],
      applied: { ...run.currentControls },
      error: run.error,
      record: { ...record, commands: [...record.commands] },
    };
  }
}

export function isTerminal(status: HostStatus): boolean {
  return TERMINAL_STATUSES.has(status);
}
