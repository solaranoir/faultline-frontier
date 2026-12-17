import { useId } from "react";

import { controlApplies, type ControlSpec, type ControlValues } from "../../engine/model";
import { BUTTON, SECTION_HEADING } from "./lab-format";

function valueText(spec: ControlSpec, value: number | string | undefined): string {
  if (value === undefined) return "not set";
  if (spec.kind === "range") return spec.unit ? `${value} ${spec.unit}` : String(value);
  return spec.options.find((option) => option.value === value)?.label ?? String(value);
}

/**
 * One native control from the model's declaration (P4-04-06): its label,
 * units, bounds, and whether its pending value differs from the one the run
 * is using (P4-04-07). A disabled control says why.
 */
export function ControlInput({
  spec,
  value,
  applied,
  disabledReason,
  onChange,
}: {
  spec: ControlSpec;
  value: number | string;
  /** The value the run is using; omitted where there is no run to compare with. */
  applied?: number | string;
  disabledReason: string | null;
  onChange: (value: number | string) => void;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  const restart = controlApplies(spec) === "restart";
  const isPending = applied !== undefined && value !== applied;
  const notes: { text: string; strong?: boolean }[] = [];
  if (spec.kind === "range") notes.push({ text: `Range ${valueText(spec, spec.min)} to ${valueText(spec, spec.max)}, in steps of ${spec.step}.` });
  if (restart) notes.push({ text: "Applies on restart." });
  if (isPending) notes.push({ text: `Pending. The run is using ${valueText(spec, applied)}.`, strong: true });
  if (disabledReason) notes.push({ text: disabledReason });

  return (
    <div className={`space-y-1 rounded-control border-l-4 pl-3 ${isPending ? "border-ff-accent" : "border-transparent"}`}>
      <label htmlFor={id} className="flex flex-wrap justify-between gap-x-2 text-sm font-semibold">
        <span>{spec.label}</span>
        {spec.kind === "range" && (
          <span aria-hidden="true" className="font-mono tabular-nums">
            {valueText(spec, value)}
          </span>
        )}
      </label>
      {spec.kind === "range" ? (
        <input
          id={id}
          type="range"
          min={spec.min}
          max={spec.max}
          step={spec.step}
          value={value}
          aria-valuetext={valueText(spec, value)}
          aria-describedby={noteId}
          disabled={disabledReason !== null}
          onChange={(event) => onChange(Number(event.target.value))}
          className="min-h-11 w-full disabled:cursor-not-allowed"
        />
      ) : (
        <select
          id={id}
          value={value}
          aria-describedby={noteId}
          disabled={disabledReason !== null}
          onChange={(event) => onChange(event.target.value)}
          className={`w-full ${BUTTON.select}`}
        >
          {spec.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
      <p id={noteId} className="text-caption text-ff-muted">
        {notes.map((note) => (
          <span key={note.text} className={`block ${note.strong ? "font-semibold text-ff-text" : ""}`}>
            {note.text}
          </span>
        ))}
      </p>
    </div>
  );
}

export function ControlPanel({
  specs,
  pending,
  applied,
  changes,
  disabledReason,
  canApply,
  onChange,
  onApply,
  onRestart,
  onResetToLab,
}: {
  specs: ControlSpec[];
  pending: ControlValues;
  applied: ControlValues;
  changes: { live: string[]; restart: string[] };
  /** Why the settings can't change now, or null when they can. */
  disabledReason: string | null;
  /** Whether live changes can be applied to the run now. */
  canApply: boolean;
  onChange: (id: string, value: number | string) => void;
  onApply: () => void;
  onRestart: () => void;
  onResetToLab: () => void;
}) {
  const anyPending = changes.live.length + changes.restart.length > 0;
  return (
    <section id="lab-controls" aria-labelledby="controls-heading" className="scroll-mt-24 space-y-4">
      <h2 id="controls-heading" className={SECTION_HEADING}>
        Controls
      </h2>
      {specs.map((spec) => (
        <ControlInput
          key={spec.id}
          spec={spec}
          value={pending[spec.id]}
          applied={applied[spec.id]}
          disabledReason={disabledReason}
          onChange={(value) => onChange(spec.id, value)}
        />
      ))}
      <p className="text-caption text-ff-muted">
        {!anyPending
          ? "The settings shown are the ones the simulation is using."
          : changes.restart.length > 0
            ? "You have changes that are not applied yet. Some apply only on a restart."
            : "You have changes that are not applied yet."}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={changes.live.length === 0 || !canApply} onClick={onApply} className={BUTTON.primary}>
          Apply changes now
        </button>
        <button type="button" onClick={onRestart} className={BUTTON.secondary}>
          Restart with these settings
        </button>
      </div>
      <button type="button" onClick={onResetToLab} className="min-h-11 text-caption text-ff-accent underline">
        Reset to the lab's starting settings
      </button>
    </section>
  );
}
