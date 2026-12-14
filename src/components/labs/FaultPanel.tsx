import { useId, useState } from "react";

import type { FaultPolicy, FaultTypeSpec, TargetSpec } from "../../engine/faults";
import { validateControls, type ControlValues } from "../../engine/model";
import { ControlInput } from "./ControlPanel";
import { faultWindow, nextFaultId, PHASE_TEXT, type FaultRow } from "./lab-faults";
import { BUTTON, SECTION_HEADING } from "./lab-format";

const defaults = (type: FaultTypeSpec): ControlValues => validateControls(type.params, {});

/**
 * Fault controls (7.4 WORKSPACE.md): pick a fault the model declares, where
 * it goes, its parameters and its window. A fault is either planned for the
 * next restart (scheduled) or injected now (runtime), as its type allows; the
 * engine checks both again. Concealed scenario faults never appear here.
 */
export function FaultPanel({
  types,
  labelTypes,
  targets,
  rows,
  durationMs,
  injectDisabledReason,
  onPlan,
  onUnplan,
  onInject,
}: {
  types: FaultTypeSpec[];
  /** Every type the rows may name, a revealed cause included; defaults to `types`. */
  labelTypes?: FaultTypeSpec[];
  targets: TargetSpec[];
  rows: FaultRow[];
  durationMs: number;
  /** Why injecting now isn't possible, or null when it is. */
  injectDisabledReason: string | null;
  onPlan: (fault: FaultPolicy) => void;
  onUnplan: (id: string) => void;
  onInject: (fault: Omit<FaultPolicy, "atMs">) => Promise<boolean>;
}) {
  const id = useId();
  const [typeId, setTypeId] = useState(types[0].id);
  const type = types.find((candidate) => candidate.id === typeId) ?? types[0];
  const [target, setTarget] = useState(type.targets[0]);
  const [params, setParams] = useState<ControlValues>(() => defaults(type));
  const [startS, setStartS] = useState(0);
  const [lastsS, setLastsS] = useState(10);
  const [untilEnd, setUntilEnd] = useState(false);

  const targetLabel = (targetId: string) => targets.find((t) => t.id === targetId)?.label ?? targetId;
  const typeLabel = (faultType: string) => (labelTypes ?? types).find((t) => t.id === faultType)?.label ?? faultType;
  const horizonS = durationMs / 1000;

  const chooseType = (next: string) => {
    const spec = types.find((candidate) => candidate.id === next)!;
    setTypeId(next);
    setTarget(spec.targets[0]);
    setParams(defaults(spec));
  };

  const draft = (): Omit<FaultPolicy, "atMs"> => ({
    id: nextFaultId(rows),
    type: type.id,
    target,
    durationMs: untilEnd ? null : Math.round(lastsS * 1000),
    params,
  });

  const runtimeReason = !type.mutability.runtime ? "This fault can only be planned before a run." : injectDisabledReason;

  return (
    <section id="lab-faults" aria-labelledby="faults-heading" className="scroll-mt-24 space-y-4">
      <h2 id="faults-heading" className={SECTION_HEADING}>
        Faults
      </h2>

      <fieldset className="space-y-3 rounded-panel border border-ff-border p-4">
        <legend className="px-1 text-sm font-semibold">New fault</legend>
        <div className="space-y-1">
          <label htmlFor={`${id}-type`} className="block text-sm font-semibold">
            Fault
          </label>
          <select id={`${id}-type`} value={type.id} onChange={(event) => chooseType(event.target.value)} aria-describedby={`${id}-type-note`} className={`w-full ${BUTTON.select}`}>
            {types.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.label}
              </option>
            ))}
          </select>
          <p id={`${id}-type-note`} className="text-caption text-ff-muted">
            {type.description} {type.overlap.kind === "reject" ? "It can't overlap another fault of its kind on the same target." : `Overlapping faults: ${type.overlap.rule}`}
          </p>
        </div>

        <div className="space-y-1">
          <label htmlFor={`${id}-target`} className="block text-sm font-semibold">
            Where
          </label>
          <select id={`${id}-target`} value={target} onChange={(event) => setTarget(event.target.value)} className={`w-full ${BUTTON.select}`}>
            {type.targets.map((targetId) => (
              <option key={targetId} value={targetId}>
                {targetLabel(targetId)}
              </option>
            ))}
          </select>
        </div>

        {type.params.map((spec) => (
          <ControlInput
            key={`${type.id}-${spec.id}`}
            spec={spec}
            value={params[spec.id]}
            disabledReason={null}
            onChange={(value) => setParams((current) => ({ ...current, [spec.id]: value }))}
          />
        ))}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor={`${id}-start`} className="block text-sm font-semibold">
              Starts at (planned)
            </label>
            <input
              id={`${id}-start`}
              type="number"
              min={0}
              max={horizonS}
              step={0.5}
              value={startS}
              aria-describedby={`${id}-start-note`}
              onChange={(event) => setStartS(Math.min(horizonS, Math.max(0, Number(event.target.value))))}
              className={`w-full ${BUTTON.select}`}
            />
            <p id={`${id}-start-note`} className="text-caption text-ff-muted">
              Seconds, 0 to {horizonS}. Injecting now starts it at the current time instead.
            </p>
          </div>
          <div className="space-y-1">
            <label htmlFor={`${id}-lasts`} className="block text-sm font-semibold">
              Lasts
            </label>
            <input
              id={`${id}-lasts`}
              type="number"
              min={0.5}
              max={horizonS}
              step={0.5}
              value={lastsS}
              disabled={untilEnd}
              aria-describedby={`${id}-lasts-note`}
              onChange={(event) => setLastsS(Math.min(horizonS, Math.max(0.5, Number(event.target.value))))}
              className={`w-full ${BUTTON.select}`}
            />
            <p id={`${id}-lasts-note`} className="text-caption text-ff-muted">
              {untilEnd ? "Off: the fault lasts until the run ends." : `Seconds, 0.5 to ${horizonS}.`}
            </p>
          </div>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={untilEnd} onChange={(event) => setUntilEnd(event.target.checked)} className="size-5" />
          Lasts until the run ends
        </label>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!type.mutability.scheduled}
            aria-describedby={`${id}-plan-note`}
            onClick={() => onPlan({ ...draft(), atMs: Math.round(startS * 1000) })}
            className={BUTTON.secondary}
          >
            Plan for the next restart
          </button>
          <button type="button" disabled={runtimeReason !== null} aria-describedby={`${id}-inject-note`} onClick={() => void onInject(draft())} className={BUTTON.primary}>
            Inject now
          </button>
        </div>
        <p id={`${id}-plan-note`} className="text-caption text-ff-muted">
          {type.mutability.scheduled ? "A planned fault is pending: it joins the run when you restart with these settings." : "This fault can't be planned before a run."}
        </p>
        <p id={`${id}-inject-note`} className="text-caption text-ff-muted">
          {runtimeReason ?? "Injecting applies at the next event boundary and is recorded, so a replay injects it at the same point."}
        </p>
      </fieldset>

      {rows.length === 0 ? (
        <p className="text-caption text-ff-muted">No faults yet. The system runs as designed until you add one.</p>
      ) : (
        <table className="w-full text-sm">
          <caption className="sr-only">Faults in this run and planned for the next</caption>
          <thead>
            <tr className="border-b border-ff-border text-left">
              <th scope="col" className="py-1.5 pr-2">Fault</th>
              <th scope="col" className="py-1.5 pr-2">When</th>
              <th scope="col" className="py-1.5">State</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.source}-${row.policy.id}`} className="border-b border-ff-border align-top">
                <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                  <span className="font-semibold">{typeLabel(row.policy.type)}</span> on {targetLabel(row.policy.target)}
                </th>
                <td className="py-1.5 pr-2">{faultWindow(row.policy)}</td>
                <td className="py-1.5">
                  <span className="font-semibold">{PHASE_TEXT[row.phase]}</span>
                  {row.source === "injected" && <span className="block text-caption text-ff-muted">Injected during the run</span>}
                  {row.droppedOnRestart && row.source === "scheduled" && <span className="block text-caption text-ff-muted">Not in the next restart</span>}
                  {row.source === "scheduled" && !row.droppedOnRestart && (
                    <button type="button" onClick={() => onUnplan(row.policy.id)} className="min-h-11 text-caption text-ff-accent underline">
                      Leave out of the next restart<span className="sr-only">: {typeLabel(row.policy.type)} on {targetLabel(row.policy.target)}</span>
                    </button>
                  )}
                  {row.source === "planned" && (
                    <button type="button" onClick={() => onUnplan(row.policy.id)} className="min-h-11 text-caption text-ff-accent underline">
                      Remove<span className="sr-only"> {typeLabel(row.policy.type)} on {targetLabel(row.policy.target)}</span>
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
