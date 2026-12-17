import type { ActiveFault, FaultPhase } from "../faults";
import type { MetricValues } from "../model";
import { getModel } from "../registry";
import { SimulationRun, type LogEntry, type RunRecord, type RunStatus, type Sample } from "../run";

/**
 * The inputs that fix a run (RECORDS.md): replaying them gives the same
 * events in the same order, so any earlier moment can be rebuilt exactly.
 */
export type RunInputs = Pick<RunRecord, "model" | "seed" | "durationMs" | "initialControls" | "faults" | "commands">;

export const inputsOf = (record: RunRecord): RunInputs => ({
  model: record.model,
  seed: record.seed,
  durationMs: record.durationMs,
  initialControls: record.initialControls,
  faults: record.faults,
  commands: record.commands,
});

/** The run as it was after event `ordinal`: never the live run, always a replay. */
export type HistoryView = {
  ordinal: number;
  nowMs: number;
  status: RunStatus;
  metrics: MetricValues;
  samples: Sample[];
  pendingEvents: number;
  faults: ActiveFault[];
  faultPhases: Record<string, FaultPhase>;
  /** The latest log entries up to `ordinal`, oldest first. */
  log: LogEntry[];
};

const LOG_WINDOW = 50;

/**
 * State history (ticket 104, P4-05-05 to -08). The checkpoint is the run's
 * initial state, which its inputs define, plus deterministic replay: moving
 * the cursor forward continues the replay, and moving it back starts again
 * from the inputs. Under the engine's budgets a whole run replays in tens of
 * milliseconds (phase4-telemetry.md), so no periodic snapshots of model state
 * are kept. The live run is never read or written: inspection can't change it.
 */
export class RunHistory {
  private readonly inputs: RunInputs;
  private run: SimulationRun;
  private nextCommand = 0;

  constructor(inputs: RunInputs) {
    this.inputs = inputs;
    this.run = this.fresh();
  }

  /** The run after `ordinal` events, with commands applied where the live run applied them. */
  at(ordinal: number, logWindow = LOG_WINDOW): HistoryView {
    const target = Math.max(0, Math.floor(ordinal));
    if (target < this.run.scheduler.processed) this.run = this.fresh();
    this.advance(target);
    const run = this.run;
    return {
      ordinal: run.scheduler.processed,
      nowMs: run.now,
      status: run.status,
      metrics: run.metrics(),
      samples: [...run.samples],
      pendingEvents: run.scheduler.pending,
      faults: run.currentFaults(),
      faultPhases: run.faultPhases(),
      log: run.log.slice(-logWindow),
    };
  }

  /** Every log entry up to `ordinal` (tests and evidence lookups). */
  logTo(ordinal: number): LogEntry[] {
    this.at(ordinal);
    return [...this.run.log];
  }

  private fresh(): SimulationRun {
    this.nextCommand = 0;
    return new SimulationRun(getModel(this.inputs.model.id, this.inputs.model.version), {
      seed: this.inputs.seed,
      durationMs: this.inputs.durationMs,
      controls: this.inputs.initialControls,
      faults: this.inputs.faults,
      captureLog: true,
    });
  }

  private advance(target: number): void {
    const { run } = this;
    const commands = this.inputs.commands;
    for (;;) {
      while (this.nextCommand < commands.length && commands[this.nextCommand].ordinal === run.scheduler.processed) {
        const command = commands[this.nextCommand++];
        if ("fault" in command) run.injectFault(command.fault);
        else run.setControls(command.controls);
      }
      if (run.scheduler.processed >= target || run.finished) return;
      if (!run.step()) return;
    }
  }
}
