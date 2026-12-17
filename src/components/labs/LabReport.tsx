import type { ReactNode } from "react";

import type { FaultTypeSpec, TargetSpec } from "../../engine/faults";
import { evaluateGoal } from "../../engine/goals";
import type { ControlSpec, ControlValues, MetricSpec } from "../../engine/model";
import type { Observation } from "../../engine/telemetry/observations";
import type { RunSnapshot } from "../../engine/worker/protocol";
import type { LabGoal } from "../../schemas/lab";
import { faultWindow } from "./lab-faults";
import { reading, SECTION_HEADING, seconds, STATUS_TEXT } from "./lab-format";
import { GoalOutcomeLabel } from "./GoalOutcomeLabel";

/** Why the run ended, in words, from its own status and error. */
function ending(snapshot: RunSnapshot): string {
  switch (snapshot.status) {
    case "completed":
      return `It ran to its horizon, ${seconds(snapshot.record.durationMs)} of simulated time.`;
    case "budget-exhausted":
      return `${snapshot.error ?? "A simulation budget ran out"}. The run stopped there; readings cover only what ran, and goals that needed the rest aren't judged.`;
    case "error":
      return `${snapshot.error ?? "The model reported an error"}. Readings cover only what ran.`;
    case "cancelled":
      return "You cancelled it. A cancelled run isn't saved.";
    default:
      return STATUS_TEXT[snapshot.status];
  }
}

/** Each command in the run, in words: which controls changed, or which fault was injected. */
function describeChanges(
  commands: RunSnapshot["record"]["commands"],
  initial: ControlValues,
  controlLabel: (id: string) => string,
  faultLabel: (type: string, target: string) => string,
): string[] {
  const lines: string[] = [];
  let previous = initial;
  for (const command of commands) {
    if ("fault" in command) {
      lines.push(`${seconds(command.atMs)}: injected ${faultLabel(command.fault.type, command.fault.target)}, ${faultWindow(command.fault)}.`);
      continue;
    }
    const changed = Object.keys(command.controls).filter((id) => command.controls[id] !== previous[id]);
    previous = command.controls;
    lines.push(`${seconds(command.atMs)}: changed ${changed.map((id) => `${controlLabel(id)} to ${command.controls[id]}`).join(", ") || "nothing"}.`);
  }
  return lines;
}

/**
 * The report shell (P4-04-12): what this run did, from its own record and
 * final snapshot only, never a stock success message, with the learner's
 * observations and the events they cite (ticket 104). Assertions join it
 * with ticket 105. A lab result never changes the lesson's completion.
 */
export function LabReport({
  snapshot,
  goals,
  highlights,
  controls,
  faultTypes,
  targets,
  observations,
  children,
}: {
  snapshot: RunSnapshot;
  goals: LabGoal[];
  highlights: MetricSpec[];
  controls: ControlSpec[];
  faultTypes: FaultTypeSpec[];
  targets: TargetSpec[];
  observations: Observation[];
  /** Further results from the record, such as assertions (ticket 105). */
  children?: ReactNode;
}) {
  const { record } = snapshot;
  const controlLabel = (id: string) => controls.find((spec) => spec.id === id)?.label ?? id;
  const faultLabel = (type: string, target: string) =>
    `${faultTypes.find((t) => t.id === type)?.label ?? type} on ${targets.find((t) => t.id === target)?.label ?? target}`;

  const changes = describeChanges(record.commands, record.initialControls, controlLabel, faultLabel);

  return (
    <section id="lab-report" aria-labelledby="report-heading" className="scroll-mt-24 space-y-4 rounded-panel border border-ff-border bg-ff-surface p-4 sm:p-5">
      <h2 id="report-heading" className={SECTION_HEADING}>
        Run report
      </h2>
      <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="font-semibold">Ending</dt>
        <dd>
          <span className="font-semibold">{STATUS_TEXT[snapshot.status]}.</span> {ending(snapshot)}
        </dd>
        <dt className="font-semibold">Simulated</dt>
        <dd>
          {seconds(snapshot.nowMs)} of {seconds(record.durationMs)}, {record.processedEvents} events, seed {record.seed}
        </dd>
        <dt className="font-semibold">Faults planned</dt>
        <dd>{record.faults.length === 0 ? "None" : record.faults.map((fault) => `${faultLabel(fault.type, fault.target)}, ${faultWindow(fault)}`).join("; ")}</dd>
        <dt className="font-semibold">During the run</dt>
        <dd>
          {changes.length === 0 ? (
            "No changes"
          ) : (
            <ul className="space-y-1">
              {changes.map((change, index) => (
                <li key={index}>{change}</li>
              ))}
            </ul>
          )}
        </dd>
        <dt className="font-semibold">Final readings</dt>
        <dd>{highlights.map((spec) => `${spec.label} ${reading(spec, snapshot.metrics)}`).join(", ")}</dd>
      </dl>
      {goals.length > 0 && (
        <ul className="space-y-1 text-sm">
          {goals.map((goal) => (
            <li key={goal.id} className="flex flex-wrap justify-between gap-2">
              <span>{goal.description}</span>
              <GoalOutcomeLabel outcome={evaluateGoal(goal, snapshot.metrics, snapshot.status)} />
            </li>
          ))}
        </ul>
      )}
      {children}
      <div className="space-y-1 text-sm">
        <h3 className="font-semibold">Observations</h3>
        {observations.length === 0 ? (
          <p className="text-ff-muted">None recorded. Add one from the event log, citing the events that show it.</p>
        ) : (
          <ul className="space-y-1">
            {observations.map((observation) => (
              <li key={observation.id}>
                {observation.text} <span className="text-ff-muted">(event {observation.ordinal}, {seconds(observation.atMs)}; evidence {observation.evidence.join(", ")})</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-caption text-ff-muted">
        This report covers this one run, with this seed. Lab results are kept apart from the lesson: they never mark it complete or incomplete.
      </p>
    </section>
  );
}
