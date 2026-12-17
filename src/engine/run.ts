import {
  controlApplies,
  validateControls,
  type AnyModel,
  type ControlValues,
  type MetricValues,
} from "./model";
import {
  FAULT_ACTIVATE,
  FAULT_RESOLVE,
  validateFault,
  type ActiveFault,
  type FaultEventPayload,
  type FaultPhase,
  type FaultPolicy,
} from "./faults";
import {
  RANDOM_ALGORITHM,
  keyedDraw,
  randomStream,
  type RandomStream,
} from "./random";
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
  /** Faults scheduled before the run starts (7.4). */
  faults?: FaultPolicy[];
  /**
   * Keep the causal event log (ticket 104): each processed event with the
   * event that scheduled it and its trace. Replays for inspection turn it
   * on; the live run doesn't need it. It never changes the run or its hash.
   */
  captureLog?: boolean;
  /** The fault types this lab offers. Omitted: every type the model declares. */
  allowedFaultTypes?: string[];
};

export type Sample = { atMs: number; metrics: MetricValues };

/**
 * One processed event in the causal log (ticket 104, P4-05-01, P4-05-04).
 * `causeId` is the event whose handling scheduled it (null when the model's
 * start-up, a command or the engine scheduled it), and `traceId` is the first
 * event of its causal chain, so every event of one request shares a trace.
 */
export type LogEntry = {
  ordinal: number;
  id: string;
  atMs: number;
  type: string;
  causeId: string | null;
  traceId: string;
};

/** A control change, applied at an event boundary and kept for replay. */
export type ControlCommand = {
  atMs: number;
  ordinal: number;
  controls: ControlValues;
};

/** A fault injected while running, at an event boundary, kept for replay. */
export type FaultCommand = {
  atMs: number;
  ordinal: number;
  fault: FaultPolicy;
};

export type RunCommand = ControlCommand | FaultCommand;

export type RunRecord = {
  model: { id: string; version: number };
  randomAlgorithm: string;
  seed: number;
  durationMs: number;
  initialControls: ControlValues;
  /** Faults scheduled before the run started. */
  faults: FaultPolicy[];
  commands: RunCommand[];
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
  readonly commands: RunCommand[] = [];
  readonly scheduledFaults: FaultPolicy[] = [];
  readonly trace: TraceEntry[] = [];
  readonly log: LogEntry[] = [];
  readonly initialControls: ControlValues;
  status: RunStatus = "ready";
  error: string | null = null;

  private controls: ControlValues;
  private readonly state: unknown;
  private readonly streams = new Map<string, RandomStream>();
  private readonly faultPolicies = new Map<string, FaultPolicy>();
  private readonly faultPhase = new Map<string, FaultPhase>();
  private readonly activeFaults = new Map<string, ActiveFault>();
  private hash = 0x811c9dc5;
  /** For the causal log: the event being handled, and each scheduled event's cause and trace. */
  private handling: string | null = null;
  private readonly causes = new Map<string, { causeId: string | null; traceId: string }>();
  private readonly traceOf = new Map<string, string>();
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
    // After the model's own start-up events, so a run without faults keeps
    // exactly the sequence numbers (and trace) it had before faults existed.
    for (const policy of options.faults ?? []) {
      const fault = this.checkFault(policy, "scheduled");
      this.scheduledFaults.push(fault);
      this.addFault(fault);
    }
  }

  /** The model's own state. Tests only: the UI reads metrics, never this. */
  get modelStateForTests(): unknown {
    return this.state;
  }

  /** Each configured fault's phase: configured → scheduled → active → resolved. */
  faultPhases(): Record<string, FaultPhase> {
    return Object.fromEntries(this.faultPhase);
  }

  /** Every fault active now, on any target (for observation, never for models). */
  currentFaults(): ActiveFault[] {
    return [...this.activeFaults.values()];
  }

  /**
   * Inject a fault at the current event boundary (runtime mutability). It
   * is recorded as a command, so replay injects it at the same boundary.
   */
  injectFault(policy: FaultPolicy): void {
    if (this.finished) throw new Error("run has finished");
    const fault = this.checkFault(policy, "runtime");
    const command: FaultCommand = {
      atMs: this.now,
      ordinal: this.scheduler.processed,
      fault,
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
    this.addFault(fault);
  }

  private checkFault(
    policy: FaultPolicy,
    when: "scheduled" | "runtime",
  ): FaultPolicy {
    return validateFault(
      this.model.faultTypes ?? [],
      this.model.targets ?? [],
      policy,
      [...this.faultPolicies.values()],
      {
        when,
        nowMs: this.now,
        horizonMs: this.options.durationMs,
        allowedTypes: this.options.allowedFaultTypes,
      },
    );
  }

  private addFault(fault: FaultPolicy): void {
    this.faultPolicies.set(fault.id, fault);
    this.faultPhase.set(fault.id, "configured");
    const payload: FaultEventPayload = { faultId: fault.id };
    if (fault.atMs === this.now && this.scheduler.processed > 0) {
      // A runtime fault starting now: an event at the fault priority would
      // run before events already processed at this instant, which the
      // scheduler rightly refuses. It starts here, at this boundary.
      this.mix(`${this.now}:${FAULT_ACTIVATE}`);
      this.activate(fault.id);
    } else {
      this.scheduler.schedule({
        at: fault.atMs,
        priority: PRIORITY.fault,
        type: FAULT_ACTIVATE,
        payload,
      });
      this.faultPhase.set(fault.id, "scheduled");
    }
    if (fault.durationMs !== null) {
      this.scheduler.schedule({
        at: fault.atMs + fault.durationMs,
        priority: PRIORITY.fault,
        type: FAULT_RESOLVE,
        payload,
      });
    }
  }

  private activate(faultId: string): void {
    const fault = this.faultPolicies.get(faultId)!;
    const active: ActiveFault = {
      id: fault.id,
      type: fault.type,
      target: fault.target,
      params: fault.params,
      sinceMs: this.now,
      untilMs: fault.durationMs === null ? null : fault.atMs + fault.durationMs,
    };
    this.activeFaults.set(faultId, active);
    this.faultPhase.set(faultId, "active");
    this.model.onFault?.(this.state, active, "active", this.context());
  }

  private resolve(faultId: string): void {
    const active = this.activeFaults.get(faultId);
    if (!active) return;
    this.activeFaults.delete(faultId);
    this.faultPhase.set(faultId, "resolved");
    this.model.onFault?.(this.state, active, "resolved", this.context());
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
    for (const spec of this.model.controls) {
      if (controlApplies(spec) === "restart" && controls[spec.id] !== this.controls[spec.id]) {
        throw new Error(`${spec.id} can only change on a restart`);
      }
    }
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
      if (this.options.captureLog) {
        const cause = this.causes.get(event.id) ?? { causeId: null, traceId: event.id };
        this.causes.delete(event.id);
        this.log.push({ ordinal: this.scheduler.processed, id: event.id, atMs: event.at, type: event.type, ...cause });
        this.handling = event.id;
      }
      if (event.type === FAULT_ACTIVATE) {
        this.activate((event.payload as FaultEventPayload).faultId);
      } else if (event.type === FAULT_RESOLVE) {
        this.resolve((event.payload as FaultEventPayload).faultId);
      } else if (event.type === SAMPLE) {
        const sample = { atMs: event.at, metrics: this.metrics() };
        this.retain(sample);
        this.samples.push(sample);
        this.scheduleSample(event.at + this.sampleEvery);
      } else {
        this.model.handle(this.state, event, this.context());
      }
      this.handling = null;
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
      faults: this.scheduledFaults,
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
      schedule: (draft: Omit<ScheduledEvent, "sequence" | "id">) => {
        const id = this.scheduler.schedule(draft).id;
        if (this.options.captureLog) {
          const causeId = this.handling;
          const traceId = causeId ? (this.traceOf.get(causeId) ?? causeId) : id;
          this.causes.set(id, { causeId, traceId });
          this.traceOf.set(id, traceId);
        }
        return id;
      },
      cancel: (id: string) => this.scheduler.cancel(id),
      random: (name: string) => {
        let stream = this.streams.get(name);
        if (!stream) {
          stream = randomStream(this.options.seed, name);
          this.streams.set(name, stream);
        }
        return stream;
      },
      draw: (name: string, key: string) =>
        keyedDraw(this.options.seed, name, key),
      faults: (target: string) =>
        [...this.activeFaults.values()].filter(
          (fault) => fault.target === target,
        ),
    };
  }
}
