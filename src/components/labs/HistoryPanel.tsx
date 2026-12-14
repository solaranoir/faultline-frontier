import { useId, useState } from "react";

import type { MetricSpec } from "../../engine/model";
import type { RunRecord } from "../../engine/run";
import { metricEvidence, type MetricEvidence } from "../../engine/telemetry/evidence";
import { inputsOf } from "../../engine/telemetry/history";
import { checkObservation, MAX_OBSERVATION_LENGTH } from "../../engine/telemetry/observations";
import { BUTTON, formatValue, SECTION_HEADING, seconds } from "./lab-format";
import type { LabHistory } from "./use-history";

/** Event types read better without the engine's prefix. */
const eventName = (type: string) => type.replace(/^engine:/, "engine ");

/**
 * The timeline cursor (P4-05-07, P4-05-08). Moving it inspects a replay of the
 * run at that event; the live run is untouched, and "Return to live" goes back.
 */
export function TimelineCursor({ history, playing, finished }: { history: LabHistory; playing: boolean; finished: boolean }) {
  const id = useId();
  const { cursor, liveOrdinal, inspecting } = history;
  const reason = playing ? "Pause to inspect the run's history." : liveOrdinal === 0 ? "Nothing has run yet." : null;
  return (
    <section id="lab-timeline" aria-labelledby="timeline-heading" className="scroll-mt-24 space-y-3">
      <h2 id="timeline-heading" className={SECTION_HEADING}>
        Timeline
      </h2>
      <div className="space-y-1">
        <label htmlFor={`${id}-cursor`} className="flex flex-wrap justify-between gap-2 text-sm font-semibold">
          <span>Inspect event</span>
          <span aria-hidden="true" className="font-mono tabular-nums">
            {cursor} of {liveOrdinal}
          </span>
        </label>
        <input
          id={`${id}-cursor`}
          type="range"
          min={0}
          max={liveOrdinal}
          step={1}
          value={cursor}
          disabled={reason !== null}
          aria-valuetext={`Event ${cursor} of ${liveOrdinal}${inspecting ? ", inspecting history" : ", live"}`}
          aria-describedby={`${id}-note`}
          onChange={(event) => history.moveTo(Number(event.target.value))}
          className="min-h-11 w-full disabled:cursor-not-allowed"
        />
        <p id={`${id}-note`} className="text-caption text-ff-muted">
          {reason ?? `Event 0 is the start; event ${liveOrdinal} is where the ${finished ? "run ended" : "live run is"}. Inspecting replays the run read-only.`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={reason !== null || cursor === 0} onClick={() => history.moveTo(cursor - 1)} className={BUTTON.secondary}>
          Back 1 event
        </button>
        <button type="button" disabled={reason !== null || !inspecting} onClick={() => history.moveTo(cursor + 1)} className={BUTTON.secondary}>
          Forward 1 event
        </button>
      </div>
    </section>
  );
}

/** The banner shown while inspecting: what's shown, and the way back to live. */
export function InspectionBanner({ history, liveNowMs }: { history: LabHistory; liveNowMs: number }) {
  if (!history.inspecting || !history.view) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border-l-4 border-ff-accent bg-ff-elevated p-3 text-sm">
      <p>
        <span className="font-semibold">Inspecting history: event {history.view.ordinal} at {seconds(history.view.nowMs)}.</span> The live run is still at{" "}
        {seconds(liveNowMs)}, unchanged. Faults and settings can't change while you inspect.
      </p>
      <button type="button" onClick={history.returnToLive} className={BUTTON.primary}>
        Return to live
      </button>
    </div>
  );
}

/**
 * The causal event log (P4-05-01, P4-05-04) at the cursor, and observations
 * that cite its events (P4-05-10). While the run plays, the log waits: it's
 * a replay, and replaying every tick would be wasted work.
 */
export function EventLog({ history, playing }: { history: LabHistory; playing: boolean }) {
  const id = useId();
  const [text, setText] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const log = history.view?.log ?? [];

  const add = () => {
    const view = history.view;
    if (!view) return;
    const observation = { text: text.trim(), ordinal: view.ordinal, atMs: view.nowMs, evidence: history.cited };
    const found = checkObservation(observation, log);
    setProblems(found);
    if (found.length > 0) return;
    history.addObservation(observation);
    setText("");
  };

  return (
    <section id="lab-log" aria-labelledby="log-heading" className="scroll-mt-24 space-y-3">
      <h2 id="log-heading" className={SECTION_HEADING}>
        Event log
      </h2>
      {playing ? (
        <p className="text-caption text-ff-muted">The log appears when the run is paused or finished.</p>
      ) : log.length === 0 ? (
        <p className="text-caption text-ff-muted">No events yet.</p>
      ) : (
        <div className="max-h-96 overflow-auto rounded-control border border-ff-border" tabIndex={0} role="group" aria-labelledby="log-heading">
          <table className="w-full text-sm">
            <caption className="sr-only">
              The last {log.length} events up to event {history.view?.ordinal}, oldest first
            </caption>
            <thead className="sticky top-0 bg-ff-surface">
              <tr className="border-b border-ff-border text-left">
                <th scope="col" className="p-1.5">Cite</th>
                <th scope="col" className="p-1.5">#</th>
                <th scope="col" className="p-1.5">Time</th>
                <th scope="col" className="p-1.5">Event</th>
                <th scope="col" className="p-1.5">Caused by</th>
                <th scope="col" className="p-1.5">Trace</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {log.map((entry) => (
                <tr key={entry.id} className="border-b border-ff-border">
                  <td className="p-1.5">
                    <input
                      type="checkbox"
                      checked={history.cited.includes(entry.id)}
                      onChange={() => history.toggleCited(entry.id)}
                      aria-label={`Cite event ${entry.ordinal}, ${eventName(entry.type)} (${entry.id})`}
                      className="size-5"
                    />
                  </td>
                  <td className="p-1.5 tabular-nums">{entry.ordinal}</td>
                  <td className="p-1.5 tabular-nums">{seconds(entry.atMs)}</td>
                  <th scope="row" className="p-1.5 text-left font-normal">
                    {eventName(entry.type)} <span className="text-ff-muted">{entry.id}</span>
                  </th>
                  <td className="p-1.5">{entry.causeId ?? "start or command"}</td>
                  <td className="p-1.5">{entry.traceId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="space-y-2">
        <label htmlFor={`${id}-text`} className="block text-sm font-semibold">
          Observation
        </label>
        <textarea
          id={`${id}-text`}
          value={text}
          maxLength={MAX_OBSERVATION_LENGTH}
          onChange={(event) => setText(event.target.value)}
          aria-describedby={`${id}-note`}
          rows={2}
          className="w-full rounded-control border border-ff-border bg-ff-elevated p-2 text-control"
        />
        <p id={`${id}-note`} className="text-caption text-ff-muted">
          What you see at this moment. Tick the events in the log that show it: {history.cited.length === 0 ? "none cited yet" : history.cited.join(", ")}.
        </p>
        {problems.length > 0 && (
          <ul className="list-disc pl-5 text-caption text-ff-danger">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
        <button type="button" disabled={playing || !history.view} onClick={add} className={BUTTON.secondary}>
          Add observation
        </button>
      </div>

      {history.observations.length > 0 && (
        <ul className="space-y-2">
          {history.observations.map((observation) => (
            <li key={observation.id} className="rounded-control border border-ff-border bg-ff-surface p-3 text-sm">
              <p>{observation.text}</p>
              <p className="text-caption text-ff-muted">
                At event {observation.ordinal} ({seconds(observation.atMs)}). Evidence: {observation.evidence.join(", ")}.
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Where a reading came from (P4-05-02): the latest events that changed it,
 * found by replaying the run measured after each event.
 */
export function MetricSources({ record, ordinal, specs, disabled }: { record: RunRecord | undefined; ordinal: number; specs: MetricSpec[]; disabled: boolean }) {
  const id = useId();
  const [metricId, setMetricId] = useState(specs[0].id);
  const [found, setFound] = useState<{ ordinal: number; evidence: MetricEvidence } | null>(null);
  const spec = specs.find((candidate) => candidate.id === metricId)!;

  const find = () => {
    if (!record) return;
    setFound({ ordinal, evidence: metricEvidence(inputsOf(record), [metricId], ordinal)[metricId] });
  };

  return (
    <div className="space-y-2 rounded-control border border-ff-border p-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <label htmlFor={`${id}-metric`} className="block text-sm font-semibold">
            Which events produced a reading?
          </label>
          <select
            id={`${id}-metric`}
            value={metricId}
            onChange={(event) => {
              setMetricId(event.target.value);
              setFound(null);
            }}
            className={`w-full ${BUTTON.select}`}
          >
            {specs.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.label}
              </option>
            ))}
          </select>
        </div>
        <button type="button" disabled={disabled || !record} onClick={find} className={BUTTON.secondary}>
          Find the events
        </button>
      </div>
      <p className="text-caption text-ff-muted">
        {spec.description}
        {spec.denominator && ` Out of ${spec.denominator}.`}
      </p>
      {found && (
        <div className="text-sm">
          {found.evidence.changes === 0 ? (
            <p>
              {spec.label} didn't change between events {found.evidence.fromOrdinal} and {found.ordinal}.
            </p>
          ) : (
            <>
              <p>
                {spec.label} changed {found.evidence.changes} times between events {found.evidence.fromOrdinal} and {found.ordinal}. The latest:
              </p>
              <ul className="list-disc pl-5 font-mono">
                {found.evidence.latest.map((change) => (
                  <li key={change.event.id}>
                    {change.event.id} ({eventName(change.event.type)}, {seconds(change.event.atMs)}): {formatValue(change.before, spec.unit)} → {formatValue(change.after, spec.unit)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
