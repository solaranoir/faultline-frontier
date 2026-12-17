import type { MetricValues } from "../model";
import { getModel } from "../registry";
import { SimulationRun, type LogEntry, type RunRecord, type RunStatus, type Sample } from "../run";
import { inputsOf, type RunInputs } from "../telemetry/history";
import type { LabAssertion } from "../../schemas/lab";

/**
 * Assertion outcomes (7.4 ticket 105, RECORDS.md). A pass covers only the
 * observed execution: it is not a proof.
 */
export type AssertionOutcome = "not-evaluated" | "failed" | "passed" | "inconclusive";

export type AssertionResult = {
  id: string;
  kind: LabAssertion["kind"];
  outcome: AssertionOutcome;
  /** Why, in words, from what was observed. */
  detail: string;
  /** Event ids that show it: the counterexample, the event it came true at, or the latest changes. */
  evidence: string[];
  assumptions: string[];
};

/** How the run ended, as an input: replay stops the same way. */
export type Termination = { status: RunStatus; atOrdinal: number };

export type Execution = {
  record: RunRecord;
  metrics: MetricValues;
  samples: Sample[];
  assertions: AssertionResult[];
};

const holds = (assertion: LabAssertion, value: number | null | undefined) =>
  value !== null && value !== undefined && (assertion.comparison === "<=" ? value <= assertion.value : value >= assertion.value);

const condition = (assertion: LabAssertion) => `${assertion.metric} ${assertion.comparison} ${assertion.value}`;

/** One assertion's running judgement, fed the metrics after every event. */
class Judge {
  private violation: LogEntry | null = null;
  private violationValue: number | null = null;
  private metAt: LogEntry | null = null;
  private observed = false;
  private lastBeforeDeadline: LogEntry | null = null;
  private changes: string[] = [];
  private previous: number | null | undefined = undefined;
  readonly assertion: LabAssertion;

  constructor(assertion: LabAssertion) {
    this.assertion = assertion;
  }

  feed(metrics: MetricValues, event: LogEntry): void {
    const a = this.assertion;
    const value = metrics[a.metric] ?? null;
    if (value !== null) this.observed = true;
    if (value !== this.previous) {
      if (this.previous !== undefined) this.changes = [...this.changes.slice(-2), event.id];
      this.previous = value;
    }
    if (a.kind === "safety" && !this.violation && value !== null && !holds(a, value)) {
      this.violation = event;
      this.violationValue = value;
    }
    if (a.kind === "liveness" && !this.metAt && event.atMs <= a.withinMs) {
      this.lastBeforeDeadline = event;
      if (holds(a, value)) this.metAt = event;
    }
  }

  result(status: RunStatus, processed: number, nowMs: number, metrics: MetricValues): AssertionResult {
    const a = this.assertion;
    const base = { id: a.id, kind: a.kind, assumptions: a.assumptions };
    const stoppedEarly = status !== "completed";
    if (processed === 0) return { ...base, outcome: "not-evaluated", detail: "Nothing ran, so there is nothing to judge.", evidence: [] };

    if (a.kind === "safety") {
      if (this.violation) {
        return {
          ...base,
          outcome: "failed",
          detail: `Counterexample: ${a.metric} was ${this.violationValue} after event ${this.violation.ordinal} at ${this.violation.atMs} ms, breaking ${condition(a)}.`,
          evidence: [this.violation.id, ...(this.violation.causeId ? [this.violation.causeId] : [])],
        };
      }
      if (stoppedEarly) return { ...base, outcome: "inconclusive", detail: `No violation of ${condition(a)} in the ${processed} events observed, but the run stopped early (${status}).`, evidence: [] };
      if (!this.observed) return { ...base, outcome: "inconclusive", detail: `${a.metric} never had a value, so ${condition(a)} wasn't observed.`, evidence: [] };
      return { ...base, outcome: "passed", detail: `${condition(a)} held after all ${processed} events observed. That covers this run only.`, evidence: [] };
    }

    if (a.kind === "liveness") {
      if (this.metAt) return { ...base, outcome: "passed", detail: `${condition(a)} first held after event ${this.metAt.ordinal}, at ${this.metAt.atMs} ms (deadline ${a.withinMs} ms).`, evidence: [this.metAt.id] };
      const sawDeadline = nowMs >= a.withinMs || status === "completed";
      if (sawDeadline) {
        return {
          ...base,
          outcome: "failed",
          detail: `${condition(a)} never held by ${a.withinMs} ms.`,
          evidence: this.lastBeforeDeadline ? [this.lastBeforeDeadline.id] : [],
        };
      }
      return { ...base, outcome: "inconclusive", detail: `The run stopped at ${nowMs} ms (${status}), before the ${a.withinMs} ms deadline, without ${condition(a)} holding.`, evidence: [] };
    }

    const value = metrics[a.metric] ?? null;
    if (stoppedEarly) return { ...base, outcome: "inconclusive", detail: `Judged at the end of a completed run; this one stopped early (${status}).`, evidence: this.changes };
    if (value === null) return { ...base, outcome: "inconclusive", detail: `${a.metric} has no data at the end, so it can't be judged.`, evidence: this.changes };
    if (processed < a.minEvents) return { ...base, outcome: "inconclusive", detail: `Only ${processed} events were observed; this needs at least ${a.minEvents}.`, evidence: this.changes };
    return holds(a, value)
      ? { ...base, outcome: "passed", detail: `${a.metric} ended at ${value}, meeting ${condition(a)}.`, evidence: this.changes }
      : { ...base, outcome: "failed", detail: `${a.metric} ended at ${value}, missing ${condition(a)}.`, evidence: this.changes };
  }
}

/**
 * Re-execute a run from its inputs (ticket 105, P4-07-09): the same model
 * version, seed, settings and planned faults, with each command applied at
 * the event boundary it was recorded at, stopping the way the run stopped.
 * Assertions are judged on the events observed here, never taken from a file.
 */
export function execute(inputs: RunInputs, termination: Termination, assertions: LabAssertion[] = []): Execution {
  const run = new SimulationRun(getModel(inputs.model.id, inputs.model.version), {
    seed: inputs.seed,
    durationMs: inputs.durationMs,
    controls: inputs.initialControls,
    faults: inputs.faults,
    captureLog: assertions.length > 0,
  });
  const judges = assertions.map((assertion) => new Judge(assertion));
  // Safety and liveness are judged after every event. End-of-run checks need
  // the readings once, so when they're alone the run skips per-event readings
  // (a 60 s Silent Outpost run would otherwise spend seconds on percentiles).
  const perEvent = judges.some((judge) => judge.assertion.kind !== "performance") ? judges : [];
  let next = 0;
  for (;;) {
    while (next < inputs.commands.length && inputs.commands[next].ordinal === run.scheduler.processed) {
      const command = inputs.commands[next++];
      if ("fault" in command) run.injectFault(command.fault);
      else run.setControls(command.controls);
    }
    if (termination.status === "cancelled" && run.scheduler.processed >= termination.atOrdinal) {
      run.cancel();
      break;
    }
    if (!run.step()) break;
    if (perEvent.length > 0) {
      const metrics = run.metrics();
      const event = run.log.at(-1)!;
      for (const judge of perEvent) judge.feed(metrics, event);
    }
  }
  if (next < inputs.commands.length) {
    throw new Error(`command ${next + 1} is at event ${inputs.commands[next].ordinal}, after the run ended at event ${run.scheduler.processed}`);
  }
  const record = run.record();
  const metrics = run.metrics();
  if (perEvent.length === 0 && run.log.length > 0) {
    for (const judge of judges) judge.feed(metrics, run.log.at(-1)!);
  }
  return {
    record,
    metrics,
    samples: [...run.samples],
    assertions: judges.map((judge) => judge.result(record.status, record.processedEvents, run.now, metrics)),
  };
}

/**
 * The outcome of each of the lab's assertions for a finished run, by id, from
 * re-executing its inputs (decision issue 372, item 3). Saved with the lab run
 * as passport evidence. Undefined when the lab has no assertions, or when the
 * run can't be re-executed (then nothing is claimed).
 */
export function judgeAssertions(
  record: RunRecord,
  assertions: LabAssertion[],
): Record<string, AssertionOutcome> | undefined {
  if (assertions.length === 0) return undefined;
  try {
    const termination = { status: record.status, atOrdinal: record.processedEvents };
    const results = execute(inputsOf(record), termination, assertions).assertions;
    return Object.fromEntries(results.map((result) => [result.id, result.outcome]));
  } catch {
    return undefined;
  }
}
