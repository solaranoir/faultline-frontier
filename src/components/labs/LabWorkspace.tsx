import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { evaluateGoal } from "../../engine/goals";
import type { MetricSpec, MetricValues } from "../../engine/model";
import { execute } from "../../engine/records/execute";
import { buildRecord } from "../../engine/records/record";
import type { Sample } from "../../engine/run";
import { inputsOf } from "../../engine/telemetry/history";
import { getModel } from "../../engine/registry";
import { TERMINAL_STATUSES } from "../../engine/worker/protocol";
import { defaultTransport, workerTransport, type TransportFactory } from "../../engine/worker/transport";
import type { Lab, LabScenario } from "../../schemas/lab";
import { ActivityShell } from "../activities/ActivityShell";
import { ControlPanel } from "./ControlPanel";
import { FaultPanel } from "./FaultPanel";
import { IncidentReveal } from "./IncidentReveal";
import { ScenarioPanel } from "./ScenarioPanel";
import { GoalOutcomeLabel } from "./GoalOutcomeLabel";
import { EventLog, InspectionBanner, MetricSources, TimelineCursor } from "./HistoryPanel";
import { faultRows, visibleFaultTypes } from "./lab-faults";
import { BUTTON, formatValue, SECTION_HEADING, seconds, STATUS_TEXT } from "./lab-format";
import type { LabMode, LabModeId } from "./lab-modes";
import { LabReport } from "./LabReport";
import { AssertionResults, RecordsPanel } from "./RecordsPanel";
import { Sparkline } from "./Sparkline";
import { TopologyView } from "./TopologyView";
import { useHistory, type LabHistory } from "./use-history";
import { SPEEDS, useLabRun, type FinishedLabRun, type LabRun, type Speed } from "./use-lab-run";

export type { FinishedLabRun } from "./use-lab-run";

const NO_METRICS: MetricValues = {};

function MetricTable({ specs, metrics }: { specs: MetricSpec[]; metrics: MetricValues }) {
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Current readings</caption>
      <tbody>
        {specs.map((spec) => (
          <tr key={spec.id} className="border-b border-ff-border">
            <th scope="row" className="py-1.5 pr-3 text-left font-normal">
              <span title={spec.description}>{spec.label}</span>
            </th>
            <td className="py-1.5 text-right font-mono tabular-nums">{formatValue(metrics[spec.id] ?? null, spec.unit)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The sparklines' values as a table (P4-05-09): the same samples, values and units. */
function SampleTable({ specs, samples }: { specs: MetricSpec[]; samples: Sample[] }) {
  if (samples.length === 0) return null;
  return (
    <details className="text-sm">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">Readings over time as a table</summary>
      <div className="max-h-80 overflow-auto" tabIndex={0} role="group" aria-label="Readings over time">
        <table className="w-full">
          <caption className="sr-only">Readings over time, one row per sample</caption>
          <thead className="sticky top-0 bg-ff-surface">
            <tr className="border-b border-ff-border text-left">
              <th scope="col" className="p-1.5">Time</th>
              {specs.map((spec) => (
                <th key={spec.id} scope="col" className="p-1.5 text-right">
                  {spec.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums">
            {samples.map((sample) => (
              <tr key={sample.atMs} className="border-b border-ff-border">
                <th scope="row" className="p-1.5 text-left font-normal">
                  {seconds(sample.atMs)}
                </th>
                {specs.map((spec) => (
                  <td key={spec.id} className="p-1.5 text-right">
                    {formatValue(sample.metrics[spec.id] ?? null, spec.unit)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** The lab's modes as links: only the ones this lesson has (P4-04-02). */
function ModeNav({ modes, active }: { modes: LabMode[]; active: LabModeId }) {
  if (modes.length < 2) return null;
  return (
    <nav aria-label="Lab modes">
      <ul className="flex flex-wrap gap-2">
        {modes.map((mode) => (
          <li key={mode.id}>
            <Link
              to={mode.path}
              aria-current={mode.id === active ? "page" : undefined}
              className="inline-flex min-h-11 items-center rounded-control border border-ff-border px-4 font-semibold text-ff-text hover:border-ff-accent aria-[current=page]:border-ff-accent aria-[current=page]:bg-ff-accent aria-[current=page]:text-ff-accent-foreground"
            >
              {mode.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Below 768px the workspace is one column: these links jump between its sections (P4-04-11). */
function SectionNav({ sections }: { sections: { id: string; label: string }[] }) {
  return (
    <nav aria-label="Lab sections" className="md:hidden">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {sections.map((section) => (
          <li key={section.id}>
            <a href={`#${section.id}`} className="inline-flex min-h-11 items-center text-ff-accent underline">
              {section.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Execution controls and the clock (P4-04-08, P4-04-09). Each button is one
 * engine command, enabled only in the lifecycle states the engine accepts it
 * in. The bar sticks to the top of the screen so the clock stays in reach.
 */
function ExecutionBar({ run, history, durationMs, onRestart }: { run: LabRun; history: LabHistory; durationMs: number; onRestart: () => void }) {
  const { status, playing, nowMs, speed, stoppedOutside } = run;
  // Any run command returns to live first: commands act on the live run, never on history.
  const live = <A extends unknown[]>(action: (...args: A) => unknown) => (...args: A) => {
    history.returnToLive();
    void action(...args);
  };
  const actions = {
    ...run.actions,
    play: live(run.actions.play),
    pause: live(run.actions.pause),
    stepEvent: live(run.actions.stepEvent),
    stepSecond: live(run.actions.stepSecond),
    skipToEnd: live(run.actions.skipToEnd),
    cancel: live(run.actions.cancel),
  };
  const finished = TERMINAL_STATUSES.has(status) || stoppedOutside !== null;
  const preparing = status === "idle";
  const idle = finished || preparing;
  return (
    <div id="lab-run" className="sticky top-0 z-10 -mx-1 scroll-mt-4 space-y-2 border-b border-ff-border bg-ff-surface px-1 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-ff-heading">Run</h2>
        <p className="font-mono text-sm tabular-nums">
          {seconds(nowMs)} of {seconds(durationMs)} · {playing ? STATUS_TEXT.running : STATUS_TEXT[status]}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {playing ? (
          <button type="button" onClick={actions.pause} className={BUTTON.primary}>
            Pause
          </button>
        ) : (
          <button type="button" disabled={idle} onClick={actions.play} className={BUTTON.primary}>
            {status === "paused" ? "Resume" : "Run"}
          </button>
        )}
        <button type="button" disabled={idle || playing} onClick={actions.stepEvent} className={BUTTON.secondary}>
          Step 1 event
        </button>
        <button type="button" disabled={idle || playing} onClick={actions.stepSecond} className={BUTTON.secondary}>
          Step 1 s
        </button>
        <button type="button" disabled={idle} onClick={actions.skipToEnd} className={BUTTON.secondary}>
          Skip to end
        </button>
        <button type="button" disabled={idle || status === "ready"} onClick={actions.cancel} className={BUTTON.secondary}>
          Cancel run
        </button>
        <button type="button" disabled={preparing && stoppedOutside === null} onClick={live(onRestart)} className={BUTTON.secondary}>
          Restart
        </button>
        <label className="ml-auto flex items-center gap-2 text-sm">
          Speed
          <select value={speed} onChange={(event) => actions.setSpeed(Number(event.target.value) as Speed)} className={BUTTON.select}>
            {SPEEDS.map((value) => (
              <option key={value} value={value}>
                {value}×
              </option>
            ))}
          </select>
        </label>
      </div>
      <InspectionBanner history={history} liveNowMs={nowMs} />
      {/* The lab's one polite live region: announcements on pause, step, finish and changes, never per event. */}
      <p role="status" aria-live="polite" className="min-h-6 text-caption text-ff-muted">
        {run.announcement}
      </p>
    </div>
  );
}

type Props = {
  lab: Lab;
  /** The lesson's modes; the workspace shows tabs only when there is more than one. */
  modes?: LabMode[];
  /** Called once per run when it finishes (completed, out of budget, or error). */
  onRunFinished?: (run: FinishedLabRun) => void;
  /** Where the engine runs. Defaults to a Web Worker when the browser has one. */
  transport?: TransportFactory;
};

/**
 * The 7.4 lab workspace (#87), inside the 7.3 Systems Lab shell: modes,
 * the run's clock and execution controls, the system's topology, its
 * readings, and the controls and faults rail, then the report. At 1280px and
 * up the main area and a controls rail sit side by side; 1024–1279px uses two
 * compact columns; below that the sections stack, with section links under
 * 768px. Every control still works at 320px.
 */
export function LabWorkspace({ lab, modes = [], onRunFinished, transport }: Props) {
  const model = getModel(lab.model.id, lab.model.version);
  const highlights = useMemo(() => lab.highlights.map((id) => model.metrics.find((spec) => spec.id === id)!), [lab.highlights, model]);
  const run = useLabRun({ lab, model, highlights, transport, onRunFinished });
  const { snapshot, status, nowMs, actions, stoppedOutside } = run;

  const record = snapshot?.record;
  const history = useHistory(record, run.playing);
  // While inspecting, every panel shows the replayed moment, never the live run.
  const shown = history.inspecting && history.view ? history.view : null;
  const metrics = shown?.metrics ?? snapshot?.metrics ?? NO_METRICS;
  const samples: Sample[] = shown?.samples ?? snapshot?.samples ?? [];
  const shownStatus = shown ? "paused" : status;
  const finished = TERMINAL_STATUSES.has(status) || stoppedOutside !== null;
  const preparing = status === "idle";
  const faultTypes = visibleFaultTypes(model);
  const targets = model.targets ?? [];
  // The Incident Drill's cause (ticket 90): concealed fault types stay out of
  // every panel, and so does any scenario that would name them, until revealed.
  const [revealed, setRevealed] = useState(false);
  const concealedTypes = (model.faultTypes ?? []).filter((type) => type.concealed).map((type) => type.id);
  const hidden = revealed ? [] : concealedTypes;
  const isHidden = (fault: { type: string }) => hidden.includes(fault.type);
  const causes = [...(record?.faults ?? run.plannedFaults)].filter((fault) => concealedTypes.includes(fault.type));
  const rows = (shown ? faultRows(record, [], shown.nowMs, shown.ordinal) : faultRows(record, run.plannedFaults, nowMs)).filter(
    (row) => !isHidden(row.policy),
  );
  const reportSnapshot = snapshot && hidden.length > 0 ? { ...snapshot, record: { ...snapshot.record, faults: snapshot.record.faults.filter((fault) => !isHidden(fault)) } } : snapshot;
  const scenarios = lab.scenarios.filter((scenario) => !(scenario.role === "mitigation" && scenario.faults.some(isHidden)));
  const activeMode = modes.find((mode) => mode.id === "incident") ? "incident" : "experimental";
  const engineWhere = (transport ?? defaultTransport()) === workerTransport ? "Web Worker" : "In page";

  // The finished run's record (ticket 105): its inputs re-executed here, with
  // the lab's assertions judged on the events that produces.
  const labRecord = useMemo(() => {
    if (!snapshot || !TERMINAL_STATUSES.has(snapshot.status) || stoppedOutside) return null;
    const termination = { status: snapshot.record.status, atOrdinal: snapshot.record.processedEvents };
    return buildRecord(lab, execute(inputsOf(snapshot.record), termination, lab.assertions), termination);
  }, [snapshot, stoppedOutside, lab]);

  const restart = (...args: Parameters<typeof actions.restart>) => {
    history.clear();
    return actions.restart(...args);
  };
  const [loadedScenario, setLoadedScenario] = useState<string | null>(null);
  const restartWithPending = () => {
    setLoadedScenario(null);
    return restart(run.pending, run.plannedFaults);
  };
  const loadScenario = (scenario: LabScenario) => {
    setLoadedScenario(scenario.id);
    return restart({ ...lab.initialControls, ...scenario.controls }, scenario.faults);
  };
  const restartAsBefore = () => restart(record?.initialControls ?? lab.initialControls, record?.faults ?? []);

  const sections = [
    { id: "lab-run", label: "Run" },
    { id: "lab-timeline", label: "Timeline" },
    ...(model.topology ? [{ id: "lab-topology", label: "Topology" }] : []),
    { id: "lab-readings", label: "Readings" },
    { id: "lab-log", label: "Event log" },
    ...(causes.length > 0 ? [{ id: "lab-incident", label: "The cause" }] : []),
    ...(scenarios.length > 0 ? [{ id: "lab-scenarios", label: "Scenarios" }] : []),
    { id: "lab-controls", label: "Controls" },
    ...(faultTypes.length > 0 ? [{ id: "lab-faults", label: "Faults" }] : []),
    ...(lab.goals.length > 0 ? [{ id: "lab-goals", label: "Goals" }] : []),
    ...(finished && snapshot ? [{ id: "lab-report", label: "Report" }] : []),
    { id: "lab-records", label: "Records" },
  ];

  const inspectingReason = "You're inspecting history. Return to live to change the run.";
  const injectReason = preparing
    ? "The lab is starting."
    : finished
      ? "The run has ended. Restart to inject faults."
      : history.inspecting
        ? inspectingReason
        : null;

  return (
    <ActivityShell name="Systems Lab" icon="breaker" detail={activeMode === "incident" ? "Incident Drill" : "Experimental"} label="Fault Injection Lab">
      <header className="space-y-3">
        <p className="font-mono text-meta font-medium uppercase text-ff-accent">Fault Injection Lab</p>
        <h1 id="lab-heading" className="font-display text-lesson-title font-bold text-ff-heading [overflow-wrap:anywhere]">
          {lab.title}
        </h1>
        <p className="max-w-reading text-body text-ff-muted">{lab.summary}</p>
      </header>

      <ModeNav modes={modes} active={activeMode} />
      <SectionNav sections={sections} />

      <ExecutionBar run={run} history={history} durationMs={lab.durationMs} onRestart={restartAsBefore} />

      <TimelineCursor history={history} playing={run.playing} finished={finished} />

      {stoppedOutside && (
        <p role="alert" className="rounded-control border-l-4 border-ff-danger bg-ff-surface p-3 text-caption">
          {stoppedOutside}
        </p>
      )}
      {snapshot?.error && status === "error" && (
        <p role="alert" className="rounded-control border-l-4 border-ff-danger bg-ff-surface p-3 text-caption">
          {snapshot.error}. Results so far are shown, but goals are not judged.
        </p>
      )}
      {status === "budget-exhausted" && (
        <p role="alert" className="rounded-control border-l-4 border-ff-warning bg-ff-surface p-3 text-caption">
          {snapshot?.error ?? "A simulation budget ran out"}. The engine stopped the run at {seconds(nowMs)} so the page stays responsive. Readings cover only what ran.
        </p>
      )}
      {status === "cancelled" && (
        <p className="rounded-control border-l-4 border-ff-border bg-ff-surface p-3 text-caption">
          This run was cancelled at {seconds(nowMs)} and isn't saved. Restart to run again.
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-8">
          {model.topology && <TopologyView topology={model.topology} metrics={metrics} metricSpecs={model.metrics} faults={rows} faultTypes={model.faultTypes ?? []} />}

          <section id="lab-readings" aria-labelledby="readings-heading" className="scroll-mt-24 space-y-4">
            <h2 id="readings-heading" className={SECTION_HEADING}>
              Readings
            </h2>
            {preparing && <p className="text-caption text-ff-muted">Preparing the lab…</p>}
            {status === "ready" && <p className="text-caption text-ff-muted">Nothing has run yet, so there are no readings. Run, step or skip to start.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              {highlights.map((spec) => (
                <Sparkline key={spec.id} label={spec.label} unit={spec.unit} values={samples.map((sample) => sample.metrics[spec.id] ?? null)} />
              ))}
            </div>
            <SampleTable specs={highlights} samples={samples} />
            <MetricTable specs={model.metrics} metrics={metrics} />
            <MetricSources record={record} ordinal={history.cursor} specs={model.metrics} disabled={run.playing || history.liveOrdinal === 0} />
          </section>

          <EventLog history={history} playing={run.playing} />

          {lab.goals.length > 0 && (
            <section id="lab-goals" aria-labelledby="goals-heading" className="scroll-mt-24 space-y-3">
              <h2 id="goals-heading" className={SECTION_HEADING}>
                Goals
              </h2>
              <p className="text-caption text-ff-muted">Judged when the run finishes.</p>
              <ul className="space-y-2">
                {lab.goals.map((goal) => (
                  <li key={goal.id} className="flex flex-wrap justify-between gap-2 rounded-control border border-ff-border bg-ff-surface p-3 text-caption">
                    <span>{goal.description}</span>
                    <GoalOutcomeLabel outcome={evaluateGoal(goal, metrics, shownStatus)} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="min-w-0 space-y-8">
          {causes.length > 0 && (
            <IncidentReveal causes={causes} types={model.faultTypes ?? []} targets={targets} revealed={revealed} onReveal={() => setRevealed(true)} />
          )}
          {scenarios.length > 0 && (
            <ScenarioPanel
              scenarios={scenarios}
              loaded={loadedScenario}
              disabledReason={preparing ? "The lab is starting." : history.inspecting ? inspectingReason : null}
              onLoad={loadScenario}
            />
          )}
          <ControlPanel
            specs={model.controls}
            pending={run.pending}
            applied={run.applied}
            changes={run.changes}
            disabledReason={preparing ? "The lab is starting." : history.inspecting ? inspectingReason : null}
            canApply={!finished && !preparing && !history.inspecting}
            onChange={actions.setControl}
            onApply={actions.applyLive}
            onRestart={restartWithPending}
            onResetToLab={() => {
              setLoadedScenario(null);
              return restart(lab.initialControls, lab.initialFaults);
            }}
          />
          {faultTypes.length > 0 && (
            <FaultPanel
              types={faultTypes}
              labelTypes={model.faultTypes}
              targets={targets}
              rows={rows}
              durationMs={lab.durationMs}
              injectDisabledReason={injectReason}
              onPlan={actions.planFault}
              onUnplan={actions.unplanFault}
              onInject={actions.injectNow}
            />
          )}
        </div>
      </div>

      {lab.experiments.length > 0 && (
        <section aria-labelledby="experiments-heading" className="space-y-3">
          <h2 id="experiments-heading" className={SECTION_HEADING}>
            Things to try
          </h2>
          <ol className="max-w-reading list-decimal space-y-2 pl-6">
            {lab.experiments.map((experiment) => (
              <li key={experiment}>{experiment}</li>
            ))}
          </ol>
        </section>
      )}

      {finished && reportSnapshot && (
        <LabReport
          snapshot={reportSnapshot}
          goals={lab.goals}
          highlights={highlights}
          controls={model.controls}
          faultTypes={model.faultTypes ?? []}
          targets={targets}
          observations={history.observations}
        >
          {labRecord && <AssertionResults lab={lab} record={labRecord} />}
        </LabReport>
      )}

      <RecordsPanel lab={lab} current={labRecord} metricSpecs={model.metrics} controlSpecs={model.controls} hiddenFaultTypes={hidden} />

      {record && (
        <details className="text-caption text-ff-muted">
          <summary className="inline-flex min-h-11 cursor-pointer items-center">Run record</summary>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono [overflow-wrap:anywhere]">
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
            {run.skipMs !== null && (
              <>
                <dt>Skip time</dt>
                <dd>{run.skipMs} ms</dd>
              </>
            )}
          </dl>
        </details>
      )}
    </ActivityShell>
  );
}
