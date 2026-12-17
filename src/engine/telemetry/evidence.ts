import type { MetricValues } from "../model";
import { getModel } from "../registry";
import { SimulationRun, type LogEntry } from "../run";
import type { RunInputs } from "./history";

/** A change in one metric, and the event that made it. */
export type MetricChange = { event: LogEntry; before: number | null; after: number | null };

export type MetricEvidence = {
  metricId: string;
  /** The first event ordinal examined: changes before it aren't counted. */
  fromOrdinal: number;
  /** How many events from `fromOrdinal` up to the ordinal changed the metric. */
  changes: number;
  /** The latest changes, oldest first. */
  latest: MetricChange[];
};

/**
 * The events that produced a metric's value (ticket 104, P4-05-02): replay
 * the run's inputs, measure after every event up to `ordinal`, and keep the
 * events after which the metric changed. Every value the workspace shows can
 * be traced this way, because metrics come only from the model's state, and
 * only events change that state. Commands (control changes and injected
 * faults) can change it too; those changes are attributed to the command,
 * which the record already lists with its ordinal.
 *
 * Measuring after every event is the cost (Cache Creek's windowed percentiles
 * take about 1 s for a whole run), so only the last `window` events before
 * the ordinal are measured; the replay before them runs unmeasured. Tests
 * pass `Infinity` to examine the whole run.
 */
export const EVIDENCE_WINDOW = 500;

export function metricEvidence(
  inputs: RunInputs,
  metricIds: string[],
  ordinal: number,
  { keep = 5, window = EVIDENCE_WINDOW }: { keep?: number; window?: number } = {},
): Record<string, MetricEvidence> {
  const run = new SimulationRun(getModel(inputs.model.id, inputs.model.version), {
    seed: inputs.seed,
    durationMs: inputs.durationMs,
    controls: inputs.initialControls,
    faults: inputs.faults,
    captureLog: true,
  });
  const fromOrdinal = Math.max(1, ordinal - window + 1);
  const result: Record<string, MetricEvidence> = Object.fromEntries(metricIds.map((id) => [id, { metricId: id, fromOrdinal, changes: 0, latest: [] }]));
  let previous: MetricValues | null = null;
  let next = 0;
  while (run.scheduler.processed < ordinal && !run.finished) {
    while (next < inputs.commands.length && inputs.commands[next].ordinal === run.scheduler.processed) {
      const command = inputs.commands[next++];
      if ("fault" in command) run.injectFault(command.fault);
      else run.setControls(command.controls);
      if (previous) previous = run.metrics();
    }
    // Measure from just before the window opens.
    if (!previous && run.scheduler.processed + 1 >= fromOrdinal) previous = run.metrics();
    if (!run.step()) break;
    if (!previous) continue;
    const current = run.metrics();
    const event = run.log.at(-1)!;
    for (const id of metricIds) {
      const before = previous[id] ?? null;
      const after = current[id] ?? null;
      if (before === after) continue;
      const evidence = result[id];
      evidence.changes++;
      evidence.latest.push({ event, before, after });
      if (evidence.latest.length > keep) evidence.latest.shift();
    }
    previous = current;
  }
  return result;
}
