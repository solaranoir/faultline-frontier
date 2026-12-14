import type { ControlSpec, MetricSpec } from "../model";
import type { LabRecord } from "./record";

export type MetricDelta = {
  id: string;
  label: string;
  unit: string;
  baseline: number | null;
  current: number | null;
  /** current − baseline, or null when either has no data. */
  change: number | null;
  /** The change as a share of the baseline, or null ("unavailable") when the baseline is 0 or missing. */
  relative: number | null;
};

export type Comparison = {
  /** False when the runs can't be compared at all: then nothing else is given. */
  comparable: boolean;
  /** Why the runs differ in ways that weaken a comparison, or why they can't be compared. */
  warnings: string[];
  controls: { id: string; label: string; baseline: number | string | undefined; current: number | string | undefined }[];
  faults: { added: string[]; removed: string[] };
  commands: { baseline: number; current: number };
  metrics: MetricDelta[];
};

const round = (value: number) => Math.round(value * 1000) / 1000;
const faultKey = (fault: LabRecord["inputs"]["faults"][number]) => `${fault.type} on ${fault.target} at ${fault.atMs} ms for ${fault.durationMs ?? "the rest of the"} ms`.replace("the rest of the ms", "the rest of the run");

/**
 * Compare a baseline record with another (ticket 105, P4-07-04 to -06). The
 * default is the same workload: model, lab, engine, seed and horizon. Runs on
 * a different model or engine can't be compared; a different seed or horizon
 * is flagged, because a difference may then be chance or a different window,
 * not the change made. Deltas use the model's own units and windows.
 */
export function compareRecords(baseline: LabRecord, current: LabRecord, metricSpecs: MetricSpec[], controlSpecs: ControlSpec[]): Comparison {
  const warnings: string[] = [];
  const empty: Comparison = { comparable: false, warnings, controls: [], faults: { added: [], removed: [] }, commands: { baseline: 0, current: 0 }, metrics: [] };

  if (baseline.model.id !== current.model.id || baseline.model.version !== current.model.version) {
    warnings.push(`They run different models (${baseline.model.id}@${baseline.model.version} and ${current.model.id}@${current.model.version}), so they can't be compared.`);
    return empty;
  }
  if (baseline.engineVersion !== current.engineVersion) {
    warnings.push(`They come from different engine versions (${baseline.engineVersion} and ${current.engineVersion}), so they can't be compared.`);
    return empty;
  }
  if (baseline.lab.id !== current.lab.id || baseline.lab.version !== current.lab.version) {
    warnings.push("They come from different labs or lab versions: the workload may differ.");
  }
  if (baseline.inputs.seed !== current.inputs.seed) {
    warnings.push(`Different seeds (${baseline.inputs.seed} and ${current.inputs.seed}): the random draws differ, so a difference may be chance rather than the change you made.`);
  }
  if (baseline.inputs.durationMs !== current.inputs.durationMs) {
    warnings.push("Different lengths: readings cover different windows.");
  }
  for (const [name, record] of [["baseline", baseline], ["current", current]] as const) {
    if (record.results.status !== "completed") warnings.push(`The ${name} run didn't finish (${record.results.status}): its readings cover only what ran.`);
  }

  const controls = controlSpecs
    .filter((spec) => baseline.inputs.initialControls[spec.id] !== current.inputs.initialControls[spec.id])
    .map((spec) => ({ id: spec.id, label: spec.label, baseline: baseline.inputs.initialControls[spec.id], current: current.inputs.initialControls[spec.id] }));
  const before = new Set(baseline.inputs.faults.map(faultKey));
  const after = new Set(current.inputs.faults.map(faultKey));

  const metrics = metricSpecs.map((spec): MetricDelta => {
    const a = baseline.results.finalMetrics[spec.id] ?? null;
    const b = current.results.finalMetrics[spec.id] ?? null;
    const change = a === null || b === null ? null : round(b - a);
    return { id: spec.id, label: spec.label, unit: spec.unit, baseline: a, current: b, change, relative: change === null || a === null || a === 0 ? null : round(change / Math.abs(a)) };
  });

  return {
    comparable: true,
    warnings,
    controls,
    faults: { added: [...after].filter((key) => !before.has(key)), removed: [...before].filter((key) => !after.has(key)) },
    commands: { baseline: baseline.inputs.commands.length, current: current.inputs.commands.length },
    metrics,
  };
}
