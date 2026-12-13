import {
  validateControls,
  type AnyModel,
  type ControlValues,
  type MetricValues,
} from "./model";
import { RANDOM_ALGORITHM, randomStream, type RandomStream } from "./random";
import {
  BudgetExceeded,
  DEFAULT_BUDGETS,
  PRIORITY,
  Scheduler,
  type Budgets,
  type ScheduledEvent,
} from "./scheduler";

/**
 * The core run's status. The worker host adds "idle" (no run yet) and
 * "paused" on top (ENGINE.md lifecycle). Saved lab runs only ever hold the
 * last three: a cancelled run is never saved.
 */
export type RunStatus =
  | "ready"
  | "running"
  | "completed"
  | "cancelled"
  | "budget-exhausted"
  | "error";

/** A processed event, normalized for golden traces and replay comparison. */
export type TraceEntry = {
  ordinal: number;
  atMs: number;
  priority: number;
  type: string;
  id: string;
};

export type RunOptions = {
  seed: number;
  durationMs: number;
  controls?: ControlValues;
  sampleEveryMs?: number;
  budgets?: Budgets;
  /** Keep every processed event in `trace` (tests and golden fixtures). */
  captureTrace?: boolean;
};

export type Sample = { atMs: number; metrics: MetricValues };

/** A control change, applied at an event boundary and kept for replay. */
export type ControlCommand = {
  atMs: number;
  ordinal: number;
  controls: ControlValues;
};

export type RunRecord = {
  model: { id: string; version: number };
  randomAlgorithm: string;
  seed: number;
  durationMs: number;
  initialControls: ControlValues;
  commands: ControlCommand[];
  status: RunStatus;
  processedEvents: number;
  traceHash: string;
};

// Engine bookkeeping runs after model events at the same instant.
const SAMPLE_PRIORITY = PRIORITY.engine;
const SAMPLE = "engine:sample";

/**
 * One deterministic simulation run. The same model version, seed, controls
 * and commands always produce the same events, metrics and trace hash.
 * Rendering never draws random numbers or reads the wall clock.
 */
export class SimulationRun {
  readonly scheduler: Scheduler;
  readonly samples: Sample[] = [];
  readonly commands: ControlCommand[] = [];
  readonly trace: TraceEntry[] = [];
  readonly initialControls: ControlValues;
  status: RunStatus = "ready";
  error: string | null = null;

  private controls: ControlValues;
  private readonly state: unknown;
  private readonly streams = new Map<string, RandomStream>();
  private hash = 0x811c9dc5;
  /** Serialized bytes of samples and commands kept so far. */
  private retained = 0;

  readonly model: AnyModel;
  readonly options: RunOptions;

  constructor(model: AnyModel, options: RunOptions) {
    this.model = model;
    this.options = options;
    this.scheduler = new Scheduler(options.budgets ?? DEFAULT_BUDGETS);
    this.initialControls = validateControls(model.controls, options.controls);
    this.controls = this.initialControls;
    this.state = model.init(this.context(), this.controls);
    this.scheduleSample(0);
  }

  get now(): number {
    return this.scheduler.now;
  }

  get currentControls(): ControlValues {
    return this.controls;
  }

  get finished(): boolean {
    return this.status !== "ready" && this.status !== "running";
  }

  /** Serialized size of what this run keeps, counted as it grows. */
  get retainedBytes(): number {
    return this.retained;
  }

  metrics(): MetricValues {
    return this.model.measure(this.state, this.now);
  }

  /** Apply new control values at the current event boundary. */
  setControls(values: ControlValues): void {
    if (this.finished) throw new Error("run has finished");
    const controls = validateControls(this.model.controls, {
      ...this.controls,
      ...values,
    });
    this.controls = controls;
    const command = {
      atMs: this.now,
      ordinal: this.scheduler.processed,
      controls,
    };
    this.commands.push(command);
    try {
      this.retain(command);
    } catch (error) {
      if (!(error instanceof BudgetExceeded)) throw error;
      this.status = "budget-exhausted";
      this.error = error.message;
      return;
    }
    this.model.applyControls(this.state, controls, this.context());
  }

  /** Stop the run where it is. Cancelled runs are never judged or saved. */
  cancel(): void {
    if (this.finished) return;
    this.status = "cancelled";
  }

  /** Process exactly one event. Returns false when the run has finished. */
  step(): boolean {
    if (this.finished) return false;
    this.status = "running";

    const nextAt = this.scheduler.peekTime();
    if (nextAt === undefined || nextAt > this.options.durationMs) {
      this.complete();
      return false;
    }

    try {
      const event = this.scheduler.next()!;
      this.mix(`${event.at}:${event.type}`);
      if (this.options.captureTrace) {
        this.trace.push({
          ordinal: this.scheduler.processed,
          atMs: event.at,
          priority: event.priority,
          type: event.type,
          id: event.id,
        });
      }
      if (event.type === SAMPLE) {
        const sample = { atMs: event.at, metrics: this.metrics() };
        this.retain(sample);
        this.samples.push(sample);
        this.scheduleSample(event.at + this.sampleEvery);
      } else {
        this.model.handle(this.state, event, this.context());
      }
    } catch (error) {
      if (error instanceof BudgetExceeded) {
        this.status = "budget-exhausted";
        this.error = error.message;
      } else {
        this.status = "error";
        this.error = error instanceof Error ? error.message : String(error);
      }
      return false;
    }
    return true;
  }

  /**
   * Process every event up to virtual time `targetMs`, but at most
   * `maxEvents`, so a caller can yield to the browser between batches.
   * Returns true when the target was reached.
   */
  advanceTo(targetMs: number, maxEvents = 2_000): boolean {
    const target = Math.min(targetMs, this.options.durationMs);
    for (let processed = 0; processed < maxEvents; processed++) {
      const nextAt = this.scheduler.peekTime();
      if (nextAt === undefined || nextAt > target) {
        if (target >= this.options.durationMs) this.complete();
        return true;
      }
      if (!this.step()) return true;
    }
    return false;
  }

  /** Run to the end (tests and "skip to results"). */
  runToEnd(): void {
    while (!this.finished) {
      this.advanceTo(this.options.durationMs, 10_000);
    }
  }

  record(): RunRecord {
    return {
      model: { id: this.model.id, version: this.model.version },
      randomAlgorithm: RANDOM_ALGORITHM,
      seed: this.options.seed,
      durationMs: this.options.durationMs,
      initialControls: this.initialControls,
      commands: this.commands,
      status: this.status,
      processedEvents: this.scheduler.processed,
      traceHash: (this.hash >>> 0).toString(16).padStart(8, "0"),
    };
  }

  private get sampleEvery(): number {
    return this.options.sampleEveryMs ?? 1_000;
  }

  private complete(): void {
    if (this.finished) return;
    this.status = "completed";
    const last = this.samples.at(-1);
    if (!last || last.atMs < this.now) {
      this.samples.push({ atMs: this.now, metrics: this.metrics() });
    }
  }

  /** Count what the run keeps; stop explicitly past the budget, never truncate. */
  private retain(value: unknown): void {
    this.retained += JSON.stringify(value).length;
    if (this.retained > this.scheduler.budgets.maxRetainedBytes) {
      throw new BudgetExceeded("maxRetainedBytes");
    }
  }

  private scheduleSample(atMs: number): void {
    if (atMs <= this.options.durationMs) {
      this.scheduler.schedule({
        at: atMs,
        priority: SAMPLE_PRIORITY,
        type: SAMPLE,
        payload: null,
      });
    }
  }

  private mix(text: string): void {
    for (let index = 0; index < text.length; index++) {
      this.hash = Math.imul(this.hash ^ text.charCodeAt(index), 16777619) >>> 0;
    }
  }

  private context() {
    return {
      now: this.scheduler.now,
      schedule: (draft: Omit<ScheduledEvent, "sequence" | "id">) =>
        this.scheduler.schedule(draft).id,
      cancel: (id: string) => this.scheduler.cancel(id),
      random: (name: string) => {
        let stream = this.streams.get(name);
        if (!stream) {
          stream = randomStream(this.options.seed, name);
          this.streams.set(name, stream);
        }
        return stream;
      },
    };
  }
}
