import type { FaultPolicy } from "../faults";
import type { ControlValues } from "../model";
import type {
  Acknowledgement,
  CommandType,
  HostMessage,
  LabRunConfig,
  RejectReason,
  RunSnapshot,
} from "./protocol";
import { TERMINAL_STATUSES } from "./protocol";
import {
  defaultTransport,
  type Transport,
  type TransportFactory,
} from "./transport";

/** How long the engine may stay silent while it owes an answer. */
export const WATCHDOG_MS = 5_000;

export type OkAcknowledgement = Extract<Acknowledgement, { ok: true }>;

export class CommandRejected extends Error {
  readonly reason: RejectReason;
  readonly command: CommandType;

  constructor(command: CommandType, reason: RejectReason, message: string) {
    super(`${command} rejected (${reason}): ${message}`);
    this.command = command;
    this.reason = reason;
  }
}

type Outstanding = {
  type: CommandType;
  resolve: (ack: OkAcknowledgement) => void;
  reject: (error: CommandRejected) => void;
};

type Timers = {
  set(callback: () => void, ms: number): unknown;
  clear(handle: unknown): void;
};

export type LabControllerOptions = {
  transport?: TransportFactory;
  /** Every snapshot of the current generation, in order. */
  onSnapshot?: (snapshot: RunSnapshot) => void;
  watchdogMs?: number;
  timers?: Timers;
};

/**
 * The page's side of the worker protocol: the same interface whatever the
 * transport (#242). It stamps each command with the run generation and a
 * fresh id, matches each acknowledgement to its command once, and discards
 * anything from an older generation.
 *
 * Reset terminates the engine and starts a new generation, so nothing the
 * old engine was doing can reach the page. The watchdog terminates an
 * engine that owes an answer and stays silent; that is recorded as an
 * external stop, never as something the model did.
 */
export class LabController {
  private generation = 0;
  private nextCommand = 1;
  private transport: Transport | null = null;
  private outstanding = new Map<string, Outstanding>();
  private running = false;
  private waiters: ((snapshot: RunSnapshot) => void)[] = [];
  private watchdog: unknown = null;
  private lastSnapshot: RunSnapshot | null = null;
  private disposed = false;
  /** Acknowledgements that matched no outstanding command (should stay 0). */
  unmatchedAcknowledgements = 0;
  /** Why the engine was stopped from outside, if it was. */
  externalStop: "watchdog" | "fatal" | null = null;

  private readonly factory: TransportFactory;
  private readonly options: LabControllerOptions;
  private readonly timers: Timers;

  constructor(options: LabControllerOptions = {}) {
    this.options = options;
    this.factory = options.transport ?? defaultTransport();
    this.timers = options.timers ?? {
      set: (callback, ms) => setTimeout(callback, ms),
      clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    };
  }

  get runGeneration(): number {
    return this.generation;
  }

  get snapshot(): RunSnapshot | null {
    return this.lastSnapshot;
  }

  initialize(config: LabRunConfig): Promise<OkAcknowledgement> {
    return this.send("initialize", { config });
  }

  /** Start or continue running toward `untilMs` (the end if omitted). */
  run(untilMs?: number): Promise<OkAcknowledgement> {
    return this.send("run", untilMs === undefined ? {} : { untilMs });
  }

  /** Run to `untilMs` (or the end) and resolve with the snapshot it stops at. */
  async advance(untilMs?: number): Promise<RunSnapshot> {
    await this.run(untilMs);
    // The host acknowledges a run before its first batch, so the stop
    // can only arrive after this point, never before.
    return new Promise<RunSnapshot>((resolve) => this.waiters.push(resolve));
  }

  pause(): Promise<OkAcknowledgement> {
    return this.send("pause");
  }

  step(): Promise<OkAcknowledgement> {
    return this.send("step");
  }

  setControls(controls: ControlValues): Promise<OkAcknowledgement> {
    return this.send("inject", { change: { kind: "controls", controls } });
  }

  /** Inject a fault at the next event boundary (only types the model allows at runtime). */
  injectFault(fault: FaultPolicy): Promise<OkAcknowledgement> {
    return this.send("inject", { change: { kind: "fault", fault } });
  }

  inspect(): Promise<OkAcknowledgement> {
    return this.send("inspect");
  }

  cancel(): Promise<OkAcknowledgement> {
    return this.send("cancel");
  }

  export(): Promise<OkAcknowledgement> {
    return this.send("export");
  }

  /** End this generation's engine and start a fresh one; nothing old gets through. */
  reset(): void {
    this.stopEngine("terminated", "the run was reset");
    this.generation++;
    this.externalStop = null;
    this.lastSnapshot = null;
  }

  dispose(): void {
    this.stopEngine("terminated", "the lab was closed");
    this.disposed = true;
  }

  private send(
    type: Exclude<CommandType, "reset">,
    body: object = {},
  ): Promise<OkAcknowledgement> {
    if (this.disposed) {
      return Promise.reject(
        new CommandRejected(type, "terminated", "the lab was closed"),
      );
    }
    if (this.externalStop) {
      return Promise.reject(
        new CommandRejected(
          type,
          "terminated",
          "the engine was stopped; reset first",
        ),
      );
    }
    const transport = this.connect();
    const commandId = `c${this.nextCommand++}`;
    const result = new Promise<OkAcknowledgement>((resolve, reject) => {
      this.outstanding.set(commandId, { type, resolve, reject });
    });
    this.armWatchdog();
    transport.post({
      ...body,
      type,
      runGeneration: this.generation,
      commandId,
    });
    return result;
  }

  private connect(): Transport {
    if (this.transport) return this.transport;
    const generation = this.generation;
    this.transport = this.factory({
      onMessage: (message) => {
        if (generation === this.generation) this.receive(message);
      },
      onFatal: (message) => {
        if (generation === this.generation)
          this.stopFromOutside("fatal", message);
      },
    });
    return this.transport;
  }

  private receive(message: HostMessage): void {
    if (message.runGeneration !== this.generation) return;

    if (message.kind === "snapshot") {
      this.accept(message.snapshot);
    } else {
      const pending =
        message.commandId === null
          ? undefined
          : this.outstanding.get(message.commandId);
      if (!pending) {
        this.unmatchedAcknowledgements++;
      } else {
        this.outstanding.delete(message.commandId!);
        if (message.ok) {
          if (pending.type === "run") this.running = true;
          if (message.snapshot) this.accept(message.snapshot);
          pending.resolve(message);
        } else {
          pending.reject(
            new CommandRejected(pending.type, message.reason, message.message),
          );
        }
      }
    }
    this.armWatchdog();
  }

  private accept(snapshot: RunSnapshot): void {
    this.lastSnapshot = snapshot;
    this.running = snapshot.status === "running";
    this.options.onSnapshot?.(snapshot);
    if (!this.running) {
      const waiters = this.waiters;
      this.waiters = [];
      for (const resolve of waiters) resolve(snapshot);
    }
  }

  /** Armed while the engine owes an answer: a command reply or the next batch. */
  private armWatchdog(): void {
    if (this.watchdog !== null) this.timers.clear(this.watchdog);
    this.watchdog = null;
    if (this.outstanding.size === 0 && !this.running) return;
    this.watchdog = this.timers.set(
      () =>
        this.stopFromOutside("watchdog", "the simulation stopped responding"),
      this.options.watchdogMs ?? WATCHDOG_MS,
    );
  }

  private stopFromOutside(cause: "watchdog" | "fatal", message: string): void {
    this.stopEngine(cause === "watchdog" ? "watchdog" : "terminated", message);
    this.externalStop = cause;
    const last = this.lastSnapshot;
    if (last && !TERMINAL_STATUSES.has(last.status)) {
      // External, not model output: the run's record keeps its own status.
      this.accept({
        ...last,
        status: "error",
        error: `Stopped from outside: ${message}`,
      });
    }
  }

  private stopEngine(reason: RejectReason, message: string): void {
    if (this.watchdog !== null) this.timers.clear(this.watchdog);
    this.watchdog = null;
    this.transport?.terminate();
    this.transport = null;
    this.running = false;
    const outstanding = [...this.outstanding.values()];
    this.outstanding.clear();
    for (const pending of outstanding)
      pending.reject(new CommandRejected(pending.type, reason, message));
    const waiters = this.waiters;
    this.waiters = [];
    if (this.lastSnapshot)
      for (const resolve of waiters) resolve(this.lastSnapshot);
  }
}
