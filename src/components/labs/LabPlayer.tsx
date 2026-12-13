import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { evaluateGoal, type GoalOutcome } from "../../engine/goals";
import type {
  ControlSpec,
  ControlValues,
  MetricSpec,
  MetricValues,
} from "../../engine/model";
import { getModel } from "../../engine/registry";
import type { RunRecord } from "../../engine/run";
import { CommandRejected, LabController } from "../../engine/worker/controller";
import {
  TERMINAL_STATUSES,
  type HostStatus,
  type LabRunConfig,
  type RunSnapshot,
} from "../../engine/worker/protocol";
import {
  defaultTransport,
  workerTransport,
  type TransportFactory,
} from "../../engine/worker/transport";
import type { Lab } from "../../schemas/lab";
import { Icon } from "../ui/Icon";
import { Sparkline } from "./Sparkline";

const TICK_MS = 100;
const SPEEDS = [1, 4, 10] as const;

/** Saved outcomes: the run's own ending. Cancelled and stopped-from-outside runs aren't saved. */
const SAVED_STATUSES = new Set(["completed", "budget-exhausted", "error"]);

function formatValue(value: number | null, unit: string): string {
  if (value === null) return "no data";
  if (unit === "%") return `${value}%`;
  return unit ? `${value} ${unit}` : String(value);
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

function describe(
  snapshot: RunSnapshot,
  highlights: MetricSpec[],
  prefix: string,
): string {
  const readings = highlights
    .map(
      (spec) =>
        `${spec.label} ${formatValue(snapshot.metrics[spec.id] ?? null, spec.unit)}`,
    )
    .join(", ");
  return `${prefix} at ${seconds(snapshot.nowMs)}: ${readings}.`;
}

const OUTCOME_TEXT: Record<GoalOutcome, string> = {
  met: "Met",
  "not-met": "Not met",
  "no-data": "No data: nothing to measure",
  "not-evaluated": "Not judged yet",
};

/** Icons repeat the outcome text; they are never the only signal. */
function GoalOutcomeLabel({ outcome }: { outcome: GoalOutcome }) {
  return (
    <span className="inline-flex items-center gap-1 font-semibold">
      {outcome === "met" && <Icon name="check" className="text-ff-success" />}
      {outcome === "not-met" && (
        <Icon name="cross" className="text-ff-danger" />
      )}
      {OUTCOME_TEXT[outcome]}
    </span>
  );
}

const STATUS_TEXT: Record<HostStatus, string> = {
  idle: "Preparing",
  ready: "Ready",
  running: "Running",
  paused: "Paused",
  completed: "Finished",
  cancelled: "Cancelled",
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
        <label
          htmlFor={id}
          className="flex justify-between gap-2 text-sm font-semibold"
        >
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
          className="w-full"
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
        className="min-h-11 w-full rounded-control border border-ff-border bg-ff-elevated px-2 py-1.5 text-control"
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

function MetricTable({
  specs,
  metrics,
}: {
  specs: MetricSpec[];
  metrics: MetricValues;
}) {
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Current readings</caption>
      <tbody>
        {specs.map((spec) => (
          <tr key={spec.id} className="border-b border-ff-border">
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
  /** Where the engine runs. Defaults to a Web Worker when the browser has one. */
  transport?: TransportFactory;
};

const NO_METRICS: MetricValues = {};

/** A rejection because the run was reset or the lab closed is expected, not an error. */
function expected(error: unknown): boolean {
  return (
    error instanceof CommandRejected &&
    (error.reason === "terminated" || error.reason === "stale-generation")
  );
}

export function LabPlayer({ lab, onRunFinished, transport }: Props) {
  const model = getModel(lab.model.id, lab.model.version);
  const highlights = useMemo(
    () =>
      lab.highlights.map((id) => model.metrics.find((spec) => spec.id === id)!),
    [lab.highlights, model],
  );

  const configFor = useCallback(
    (controls: ControlValues): LabRunConfig => ({
      modelId: model.id,
      modelVersion: model.version,
      seed: lab.seed,
      durationMs: lab.durationMs,
      controls,
    }),
    [model, lab.seed, lab.durationMs],
  );

  // The engine runs behind the controller; snapshots are what React renders.
  const controllerRef = useRef<LabController | null>(null);
  const [snapshot, setSnapshot] = useState<RunSnapshot | null>(null);
  const [pending, setPending] = useState<ControlValues>(() => ({
    ...lab.initialControls,
  }));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(4);
  const [announcement, setAnnouncement] = useState("");
  // Wall-clock time of the last "Skip to end", measured on the page, outside
  // the engine: it never feeds the run, its record or its trace (ticket 102).
  const [skipMs, setSkipMs] = useState<number | null>(null);
  const engineWhere =
    (transport ?? defaultTransport()) === workerTransport
      ? "Web Worker"
      : "In page";

  // Snapshot handling runs outside React's render, so it reads these refs.
  const playingRef = useRef(playing);
  const onRunFinishedRef = useRef(onRunFinished);
  const goalsRef = useRef(lab.goals);
  const highlightsRef = useRef(highlights);
  useEffect(() => {
    playingRef.current = playing;
    onRunFinishedRef.current = onRunFinished;
    goalsRef.current = lab.goals;
    highlightsRef.current = highlights;
  });

  useEffect(() => {
    let reportedGeneration = -1;
    const controller = new LabController({
      transport,
      onSnapshot: (next) => {
        setSnapshot(next);
        if (!TERMINAL_STATUSES.has(next.status)) return;
        if (playingRef.current) {
          playingRef.current = false;
          setPlaying(false);
          setAnnouncement(
            describe(next, highlightsRef.current, STATUS_TEXT[next.status]),
          );
        }
        // Report each run exactly once, however it finished (play, step or skip).
        if (
          SAVED_STATUSES.has(next.record.status) &&
          reportedGeneration !== controller.runGeneration
        ) {
          reportedGeneration = controller.runGeneration;
          onRunFinishedRef.current?.({
            record: next.record,
            controls: { ...next.applied },
            goals: Object.fromEntries(
              goalsRef.current.map((goal) => [
                goal.id,
                evaluateGoal(goal, next.metrics, next.status),
              ]),
            ),
          });
        }
      },
    });
    controllerRef.current = controller;
    controller.initialize(configFor(lab.initialControls)).catch((error) => {
      if (!expected(error))
        setAnnouncement(`The lab could not start: ${(error as Error).message}`);
    });
    return () => {
      controller.dispose();
      if (controllerRef.current === controller) controllerRef.current = null;
    };
  }, [transport, configFor, lab.initialControls]);

  const status: HostStatus = snapshot?.status ?? "idle";
  const nowMs = snapshot?.nowMs ?? 0;
  const metrics = snapshot?.metrics ?? NO_METRICS;
  const applied = snapshot?.applied ?? lab.initialControls;
  const finished = TERMINAL_STATUSES.has(status);
  const preparing = status === "idle";
  const changed = model.controls.some(
    (spec) => pending[spec.id] !== applied[spec.id],
  );

  /** Send a command; announce what it ended at, or why it didn't apply. */
  const command = useCallback(
    async <T,>(send: (controller: LabController) => Promise<T>) => {
      const controller = controllerRef.current;
      if (!controller) return undefined;
      try {
        return await send(controller);
      } catch (error) {
        if (!expected(error))
          setAnnouncement(`That didn't apply: ${(error as Error).message}`);
        return undefined;
      }
    },
    [],
  );

  // Playing advances a virtual-time target each tick. Speed only changes how
  // fast the target moves: the events and their order never depend on it.
  useEffect(() => {
    if (!playing) return;
    const controller = controllerRef.current;
    if (!controller) return;
    let target = controller.snapshot?.nowMs ?? 0;
    const timer = window.setInterval(() => {
      target = Math.min(target + TICK_MS * speed, lab.durationMs);
      controller.run(target).catch(() => undefined);
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [playing, speed, lab.durationMs]);

  const play = () => {
    playingRef.current = true;
    setPlaying(true);
  };

  const pause = async () => {
    playingRef.current = false;
    setPlaying(false);
    const ack = await command((controller) => controller.pause());
    if (ack?.snapshot)
      setAnnouncement(describe(ack.snapshot, highlights, "Paused"));
  };

  const stepOneSecond = async () => {
    const next = await command((controller) =>
      controller.advance(nowMs + 1_000),
    );
    if (next) {
      const done = TERMINAL_STATUSES.has(next.status);
      setAnnouncement(
        describe(next, highlights, done ? STATUS_TEXT[next.status] : "Stepped"),
      );
    }
  };

  const skipToEnd = async () => {
    playingRef.current = false;
    setPlaying(false);
    const started = performance.now();
    const next = await command((controller) => controller.advance());
    if (next) {
      if (next.status === "completed" || next.status === "budget-exhausted") {
        setSkipMs(Math.round(performance.now() - started));
      }
      setAnnouncement(describe(next, highlights, STATUS_TEXT[next.status]));
    }
  };

  const apply = async () => {
    const ack = await command((controller) => controller.setControls(pending));
    if (ack?.snapshot)
      setAnnouncement(`Settings applied at ${seconds(ack.snapshot.nowMs)}.`);
  };

  const restart = async (controls: ControlValues) => {
    playingRef.current = false;
    setPlaying(false);
    setPending({ ...controls });
    const ack = await command((controller) => {
      controller.reset();
      return controller.initialize(configFor(controls));
    });
    if (ack)
      setAnnouncement(
        "Restarted from the beginning with the same random seed.",
      );
  };

  const record = snapshot?.record;
  const sampleSeries = (id: string) =>
    (snapshot?.samples ?? []).map((sample) => sample.metrics[id] ?? null);

  return (
    <section aria-labelledby="lab-heading" className="space-y-8">
      <header className="space-y-3">
        <p className="font-mono text-meta font-medium uppercase text-ff-accent">
          Fault Injection Lab
        </p>
        <h1
          id="lab-heading"
          className="font-display text-lesson-title font-bold text-ff-heading [overflow-wrap:anywhere]"
        >
          {lab.title}
        </h1>
        <p className="max-w-reading text-body text-ff-muted">{lab.summary}</p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section aria-labelledby="controls-heading" className="space-y-4">
          <h2
            id="controls-heading"
            className="font-display text-section font-bold text-ff-heading"
          >
            Controls
          </h2>
          {model.controls.map((spec) => (
            <ControlInput
              key={spec.id}
              spec={spec}
              value={pending[spec.id]}
              disabled={finished || preparing}
              onChange={(value) =>
                setPending((current) => ({ ...current, [spec.id]: value }))
              }
            />
          ))}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!changed || finished || preparing}
              onClick={apply}
              className="min-h-11 rounded-control border border-ff-accent bg-ff-accent px-4 py-2 font-semibold text-ff-accent-foreground enabled:hover:shadow-[inset_0_0_0_2px_currentColor] disabled:cursor-not-allowed disabled:opacity-55"
            >
              Apply changes now
            </button>
            <button
              type="button"
              onClick={() => restart(pending)}
              className="min-h-11 rounded-control border border-ff-accent px-4 py-2 font-semibold text-ff-accent hover:shadow-[inset_0_0_0_2px_currentColor]"
            >
              Restart with these settings
            </button>
          </div>
          <p className="text-caption text-ff-muted">
            {changed
              ? "You have changes that are not applied yet."
              : "The settings shown are the ones the simulation is using."}
          </p>
          <button
            type="button"
            onClick={() => restart(lab.initialControls)}
            className="min-h-11 text-caption text-ff-accent underline"
          >
            Reset to the lab's starting settings
          </button>
        </section>

        <section aria-labelledby="run-heading" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="run-heading"
              className="font-display text-section font-bold text-ff-heading"
            >
              Live status
            </h2>
            <p className="font-mono text-sm">
              {seconds(nowMs)} of {seconds(lab.durationMs)} ·{" "}
              {playing ? STATUS_TEXT.running : STATUS_TEXT[status]}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {playing ? (
              <button
                type="button"
                onClick={pause}
                className="min-h-11 rounded-control border border-ff-accent bg-ff-accent px-4 py-2 font-semibold text-ff-accent-foreground hover:shadow-[inset_0_0_0_2px_currentColor]"
              >
                Pause
              </button>
            ) : (
              <button
                type="button"
                disabled={finished || preparing}
                onClick={play}
                className="min-h-11 rounded-control border border-ff-accent bg-ff-accent px-4 py-2 font-semibold text-ff-accent-foreground enabled:hover:shadow-[inset_0_0_0_2px_currentColor] disabled:cursor-not-allowed disabled:opacity-55"
              >
                {status === "ready" || preparing ? "Run" : "Resume"}
              </button>
            )}
            <button
              type="button"
              disabled={finished || playing || preparing}
              onClick={stepOneSecond}
              className="min-h-11 rounded-control border border-ff-accent px-3 py-2 font-semibold text-ff-accent enabled:hover:shadow-[inset_0_0_0_2px_currentColor] disabled:cursor-not-allowed disabled:opacity-55"
            >
              Step 1 s
            </button>
            <button
              type="button"
              disabled={finished || preparing}
              onClick={skipToEnd}
              className="min-h-11 rounded-control border border-ff-accent px-3 py-2 font-semibold text-ff-accent enabled:hover:shadow-[inset_0_0_0_2px_currentColor] disabled:cursor-not-allowed disabled:opacity-55"
            >
              Skip to end
            </button>
            <label className="ml-auto flex items-center gap-2 text-sm">
              Speed
              <select
                value={speed}
                onChange={(event) =>
                  setSpeed(
                    Number(event.target.value) as (typeof SPEEDS)[number],
                  )
                }
                className="min-h-11 rounded-control border border-ff-border bg-ff-elevated px-2 py-1 text-control"
              >
                {SPEEDS.map((value) => (
                  <option key={value} value={value}>
                    {value}×
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p
            role="status"
            aria-live="polite"
            className="min-h-6 text-caption text-ff-muted"
          >
            {announcement}
          </p>
          {snapshot?.error && (
            <p
              role="alert"
              className="rounded-control border-l-4 border-ff-danger bg-ff-surface p-3 text-caption"
            >
              {snapshot.error}. Results so far are shown, but goals are not
              judged.
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {highlights.map((spec) => (
              <Sparkline
                key={spec.id}
                label={spec.label}
                unit={spec.unit}
                values={sampleSeries(spec.id)}
              />
            ))}
          </div>

          <MetricTable specs={model.metrics} metrics={metrics} />
        </section>
      </div>

      {lab.goals.length > 0 && (
        <section aria-labelledby="goals-heading" className="space-y-3">
          <h2
            id="goals-heading"
            className="font-display text-section font-bold text-ff-heading"
          >
            Goals
          </h2>
          <p className="text-caption text-ff-muted">
            Judged when the run finishes.
          </p>
          <ul className="space-y-2">
            {lab.goals.map((goal) => (
              <li
                key={goal.id}
                className="flex flex-wrap justify-between gap-2 rounded-control border border-ff-border bg-ff-surface p-3 text-caption"
              >
                <span>{goal.description}</span>
                <GoalOutcomeLabel
                  outcome={evaluateGoal(goal, metrics, status)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {lab.experiments.length > 0 && (
        <section aria-labelledby="experiments-heading" className="space-y-3">
          <h2
            id="experiments-heading"
            className="font-display text-section font-bold text-ff-heading"
          >
            Things to try
          </h2>
          <ol className="max-w-reading list-decimal space-y-2 pl-6">
            {lab.experiments.map((experiment) => (
              <li key={experiment}>{experiment}</li>
            ))}
          </ol>
        </section>
      )}

      {record && (
        <details className="text-caption text-ff-muted">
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
            <dt>Engine</dt>
            <dd>{engineWhere}</dd>
            {skipMs !== null && (
              <>
                <dt>Skip time</dt>
                <dd>{skipMs} ms</dd>
              </>
            )}
          </dl>
        </details>
      )}
    </section>
  );
}
