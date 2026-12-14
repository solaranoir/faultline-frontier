import type { FaultPolicy, FaultTypeSpec, TargetSpec } from "../../engine/faults";
import { BUTTON, SECTION_HEADING } from "./lab-format";
import { faultWindow } from "./lab-faults";

/** "3% of calls, 800 ms extra": the cause's parameters, with their units. */
function describeParams(type: FaultTypeSpec, fault: FaultPolicy): string {
  return type.params
    .map((spec) => {
      const value = fault.params[spec.id] ?? ("default" in spec ? spec.default : "");
      const unit = "unit" in spec && spec.unit ? (spec.unit === "%" ? "%" : ` ${spec.unit}`) : "";
      return `${spec.label.toLowerCase()} ${value}${unit}`;
    })
    .join(", ");
}

/**
 * The Incident Drill's reveal (ticket 90). The run's concealed faults stay out
 * of every panel until the learner asks; this is the only place they appear.
 */
export function IncidentReveal({
  causes,
  types,
  targets,
  revealed,
  onReveal,
}: {
  causes: FaultPolicy[];
  types: FaultTypeSpec[];
  targets: TargetSpec[];
  revealed: boolean;
  onReveal: () => void;
}) {
  return (
    <section id="lab-incident" aria-labelledby="incident-heading" className="scroll-mt-24 space-y-3">
      <h2 id="incident-heading" className={SECTION_HEADING}>
        The cause
      </h2>
      {revealed ? (
        <ul className="space-y-2" aria-live="polite">
          {causes.map((cause) => {
            const type = types.find((candidate) => candidate.id === cause.type);
            const target = targets.find((candidate) => candidate.id === cause.target)?.label ?? cause.target;
            return (
              <li key={cause.id} className="rounded-control border-l-4 border-ff-accent bg-ff-surface p-3">
                <p className="font-semibold text-ff-heading">
                  {type?.label ?? cause.type} on {target}
                </p>
                <p className="text-caption">
                  {type ? `${describeParams(type, cause)}, ` : ""}
                  {faultWindow(cause)}.
                </p>
                {type && <p className="text-caption text-ff-muted">{type.description}</p>}
              </li>
            );
          })}
        </ul>
      ) : (
        <>
          <p className="text-caption">
            This incident's cause is hidden, as it would be on call. Investigate with the readings and the request traces, decide on a fix, then reveal the cause to check your diagnosis.
          </p>
          <button type="button" className={BUTTON.secondary} onClick={onReveal}>
            Reveal the cause
          </button>
        </>
      )}
    </section>
  );
}
