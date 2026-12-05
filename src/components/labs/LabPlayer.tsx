import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { evaluateGoal, type GoalOutcome } from "../../engine/goals";
import type { ControlSpec, ControlValues, MetricSpec, MetricValues } from "../../engine/model";
import { getModel } from "../../engine/registry";
import { SimulationRun, type RunRecord, type RunStatus, type Sample } from "../../engine/run";
import type { Lab } from "../../schemas/lab";
import { Sparkline } from "./Sparkline";

const TICK_MS = 100;
const SPEEDS = [1, 4, 10] as const;

type Snapshot = {
  nowMs: number;
  status: RunStatus;
  metrics: MetricValues;
  samples: Sample[];
  applied: ControlValues;
  error: string | null;
};

function snapshotOf(run: SimulationRun): Snapshot {
  return {
    nowMs: run.now,
    status: run.status,
    metrics: run.metrics(),
    samples: [...run.samples],
    applied: run.currentControls,
    error: run.error,
  };
}

function formatValue(value: number | null, unit: string): string {
  if (value === null) return "no data";
  if (unit === "%") return `${value}%`;
  return unit ? `${value} ${unit}` : String(value);
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

function describe(run: SimulationRun, highlights: MetricSpec[], prefix: string): string {
  const metrics = run.metrics();
  const readings = highlights
    .map((spec) => `${spec.label} ${formatValue(metrics[spec.id] ?? null, spec.unit)}`)
    .join(", ");
  return `${prefix} at ${seconds(run.now)}: ${readings}.`;
}

const OUTCOME_TEXT: Record<GoalOutcome, string> = {
  met: "✓ Met",
  "not-met": "✗ Not met",
  "no-data": "No data: nothing to measure",
  "not-evaluated": "Not judged yet",
};

const STATUS_TEXT: Record<RunStatus, string> = {
  ready: "Ready",
  "in-progress": "Running",
  completed: "Finished",
  "budget-exhausted": "Stopped: simulation budget exhausted",
  error: "Stopped: error",
};

function ControlInput({
  spec,
  value,
  disabled,
  onChange,
}: {
  spec: ControlSpec;
  value: number | string;
  disabled: boolean;
  onChange: (value: number | string) => void;
}) {
  const id = useId();

  if (spec.kind === "range") {
    return (
      <div className="space-y-1">
        <label htmlFor={id} className="flex justify-between gap-2 text-sm font-semibold">
          <span>{spec.label}</span>
          <span aria-hidden="true">
            {value} {spec.unit}
          </span>
        </label>
        <input
          id={id}
          type="range"
          min={spec.min}
          max={spec.max}
          step={spec.step}
          value={value}
          aria-valuetext={`${value} ${spec.unit}`}
          disabled={disabled}
          onChange={(event) => onChange(Number(event.target.value))}
          className="w-full accent-amber-400"
        />
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-semibold">
        {spec.label}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-white/20 bg-black/30 px-2 py-1.5"
      >
        {spec.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function MetricTable({ specs, metrics }: { specs: MetricSpec[]; metrics: MetricValues }) {
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Current readings</caption>
      <tbody>
        {specs.map((spec) => (
          <tr key={spec.id} className="border-b border-white/10">
            <th scope="row" className="py-1.5 pr-3 text-left font-normal">
              <span title={spec.description}>{spec.label}</span>
            </th>
            <td className="py-1.5 text-right font-mono tabular-nums">
              {formatValue(metrics[spec.id] ?? null, spec.unit)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** What a finished run reports to its host page. */
export type FinishedLabRun = {
  record: RunRecord;
  controls: ControlValues;
  goals: Record<string, GoalOutcome>;
};

type Props = {
  lab: Lab;
  /** Called once per run when it finishes (completed, out of budget, or error). */
  onRunFinished?: (run: FinishedLabRun) => void;
};

export function LabPlayer({ lab, onRunFinished }: Props) {
  const model = getModel(lab.model.id, lab.model.version);
  const highlights = useMemo(
    () => lab.highlights.map((id) => model.metrics.find((spec) => spec.id === id)!),
    [lab.highlights, model]
  );

  const createRun = useCallback(
    (controls: ControlValues) =>
      new SimulationRun(model, { seed: lab.seed, durationMs: lab.durationMs, controls }),
    [model, lab.seed, lab.durationMs]
  );

  // The run is a mutable engine object; snapshots are what React renders.
  const [run, setRun] = useState(() => createRun(lab.initialControls));
  const [snapshot, setSnapshot] = useState<Snapshot>(() => snapshotOf(run));
  const [pending, setPending] = useState<ControlValues>(() => run.currentControls);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(4);
  const [announcement, setAnnouncement] = useState("");

  const finished = snapshot.status !== "ready" && snapshot.status !== "in-progress";
  const changed = model.controls.some((spec) => pending[spec.id] !== snapshot.applied[spec.id]);

  const refresh = useCallback(() => setSnapshot(snapshotOf(run)), [run]);

  // Report each run exactly once, however it finished (play, step or skip).
  const reported = useRef<SimulationRun | null>(null);
  useEffect(() => {
    if (!finished || reported.current === run) return;
    reported.current = run;
    onRunFinished?.({
      record: run.record(),
      controls: { ...run.currentControls },
      goals: Object.fromEntries(
        lab.goals.map((goal) => [goal.id, evaluateGoal(goal, run.metrics(), run.status)])
      ),
    });
  }, [finished, run, lab.goals, onRunFinished]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      run.advanceTo(run.now + TICK_MS * speed, 5_000);
      if (run.finished) {
        setPlaying(false);
        setAnnouncement(describe(run, highlights, STATUS_TEXT[run.status]));
      }
      refresh();
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [playing, speed, run, refresh, highlights]);

  const pause = () => {
    setPlaying(false);
    setAnnouncement(describe(run, highlights, "Paused"));
  };

  const stepOneSecond = () => {
    run.advanceTo(run.now + 1_000, 100_000);
    refresh();
    setAnnouncement(describe(run, highlights, run.finished ? STATUS_TEXT[run.status] : "Stepped"));
  };

  const skipToEnd = () => {
    setPlaying(false);
    run.runToEnd();
    refresh();
    setAnnouncement(describe(run, highlights, STATUS_TEXT[run.status]));
  };

  const apply = () => {
    run.setControls(pending);
    refresh();
    setAnnouncement(`Settings applied at ${seconds(run.now)}.`);
  };

  const restart = (controls: ControlValues) => {
    setPlaying(false);
    const next = createRun(controls);
    setRun(next);
    setSnapshot(snapshotOf(next));
    setPending(next.currentControls);
    setAnnouncement("Restarted from the beginning with the same random seed.");
  };

  const record = run.record();
  const sampleSeries = (id: string) =>
    snapshot.samples.map((sample) => sample.metrics[id] ?? null);

  return (
    <section aria-labelledby="lab-heading" className="space-y-8">
      <header className="space-y-3">
        <p className="text-sm font-semibold uppercase tracking-widest text-frontier-amber">
          Fault Injection Lab
        </p>
        <h1 id="lab-heading" className="text-3xl font-bold">
          {lab.title}
        </h1>
        <p className="text-frontier-text/80">{lab.summary}</p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section aria-labelledby="controls-heading" className="space-y-4">
          <h2 id="controls-heading" className="text-xl font-semibold">
            Controls
          </h2>
          {model.controls.map((spec) => (
            <ControlInput
              key={spec.id}
              spec={spec}
              value={pending[spec.id]}
              disabled={finished}
              onChange={(value) => setPending((current) => ({ ...current, [spec.id]: value }))}
            />
          ))}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!changed || finished}
              onClick={apply}
              className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50"
            >
              Apply changes now
            </button>
            <button
              type="button"
              onClick={() => restart(pending)}
              className="rounded-lg border border-slate-500 px-4 py-2"
            >
              Restart with these settings
            </button>
          </div>
          <p className="text-sm text-frontier-text/70">
            {changed
              ? "You have changes that are not applied yet."
              : "The settings shown are the ones the simulation is using."}
          </p>
          <button
            type="button"
            onClick={() => restart(lab.initialControls)}
            className="text-sm text-frontier-teal underline"
          >
            Reset to the lab's starting settings
          </button>
        </section>

        <section aria-labelledby="run-heading" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="run-heading" className="text-xl font-semibold">
              Live status
            </h2>
            <p className="font-mono text-sm">
              {seconds(snapshot.nowMs)} of {seconds(lab.durationMs)} · {STATUS_TEXT[snapshot.status]}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {playing ? (
              <button type="button" onClick={pause} className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950">
                Pause
              </button>
            ) : (
              <button
                type="button"
                disabled={finished}
                onClick={() => setPlaying(true)}
                className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50"
              >
                {snapshot.status === "ready" ? "Run" : "Resume"}
              </button>
            )}
            <button
              type="button"
              disabled={finished || playing}
              onClick={stepOneSecond}
              className="rounded-lg border border-slate-500 px-3 py-2 disabled:opacity-50"
            >
              Step 1 s
            </button>
            <button
              type="button"
              disabled={finished}
              onClick={skipToEnd}
              className="rounded-lg border border-slate-500 px-3 py-2 disabled:opacity-50"
            >
              Skip to end
            </button>
            <label className="ml-auto flex items-center gap-2 text-sm">
              Speed
              <select
                value={speed}
                onChange={(event) => setSpeed(Number(event.target.value) as (typeof SPEEDS)[number])}
                className="rounded-lg border border-white/20 bg-black/30 px-2 py-1"
              >
                {SPEEDS.map((value) => (
                  <option key={value} value={value}>
                    {value}×
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p role="status" aria-live="polite" className="min-h-6 text-sm text-frontier-text/80">
            {announcement}
          </p>
          {snapshot.error && (
            <p role="alert" className="rounded-lg border-l-4 border-red-400 bg-frontier-panel p-3 text-sm">
              {snapshot.error}. Results so far are shown, but goals are not judged.
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {highlights.map((spec) => (
              <Sparkline key={spec.id} label={spec.label} unit={spec.unit} values={sampleSeries(spec.id)} />
            ))}
          </div>

          <MetricTable specs={model.metrics} metrics={snapshot.metrics} />
        </section>
      </div>

      {lab.goals.length > 0 && (
        <section aria-labelledby="goals-heading" className="space-y-3">
          <h2 id="goals-heading" className="text-xl font-semibold">
            Goals
          </h2>
          <p className="text-sm text-frontier-text/70">Judged when the run finishes.</p>
          <ul className="space-y-2">
            {lab.goals.map((goal) => (
              <li key={goal.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-frontier-panel p-3 text-sm">
                <span>{goal.description}</span>
                <span className="font-semibold">
                  {OUTCOME_TEXT[evaluateGoal(goal, snapshot.metrics, snapshot.status)]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {lab.experiments.length > 0 && (
        <section aria-labelledby="experiments-heading" className="space-y-3">
          <h2 id="experiments-heading" className="text-xl font-semibold">
            Things to try
          </h2>
          <ol className="list-decimal space-y-2 pl-6 text-frontier-text/90">
            {lab.experiments.map((experiment) => (
              <li key={experiment}>{experiment}</li>
            ))}
          </ol>
        </section>
      )}

      <details className="text-sm text-frontier-text/70">
        <summary className="cursor-pointer">Run record</summary>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono">
          <dt>Model</dt>
          <dd>
            {record.model.id}@{record.model.version}
          </dd>
          <dt>Seed</dt>
          <dd>{record.seed}</dd>
          <dt>Random</dt>
          <dd>{record.randomAlgorithm}</dd>
          <dt>Events</dt>
          <dd>{record.processedEvents}</dd>
          <dt>Changes</dt>
          <dd>{record.commands.length}</dd>
          <dt>Trace</dt>
          <dd>{record.traceHash}</dd>
        </dl>
      </details>
    </section>
  );
}
