import { useId } from "react";
import type { LabScenario } from "../../schemas/lab";
import { BUTTON, SECTION_HEADING } from "./lab-format";

const ROLE_TEXT: Record<LabScenario["role"], string> = {
  baseline: "Baseline",
  failure: "Failure",
  mitigation: "Mitigation",
};

/**
 * The lab's named starting points (ticket 90): each restarts the run with the
 * lab's controls, the scenario's overrides and its fault plan.
 */
export function ScenarioPanel({
  scenarios,
  loaded,
  disabledReason,
  onLoad,
}: {
  scenarios: LabScenario[];
  loaded: string | null;
  disabledReason: string | null;
  onLoad: (scenario: LabScenario) => void;
}) {
  const reasonId = useId();
  return (
    <section id="lab-scenarios" aria-labelledby="scenarios-heading" className="scroll-mt-24 space-y-3">
      <h2 id="scenarios-heading" className={SECTION_HEADING}>
        Scenarios
      </h2>
      {disabledReason && (
        <p id={reasonId} className="text-caption text-ff-muted">
          {disabledReason}
        </p>
      )}
      <ul className="space-y-3">
        {scenarios.map((scenario) => {
          const isLoaded = loaded === scenario.id;
          return (
            <li key={scenario.id} className="space-y-2 rounded-control border border-ff-border p-3">
              <p className="font-mono text-meta uppercase text-ff-muted">{ROLE_TEXT[scenario.role]}</p>
              <p className="font-semibold text-ff-heading">{scenario.label}</p>
              <p className="text-caption">{scenario.description}</p>
              <button
                type="button"
                className={BUTTON.secondary}
                disabled={disabledReason !== null}
                aria-describedby={disabledReason ? reasonId : undefined}
                aria-label={`Load and restart: ${scenario.label}`}
                onClick={() => onLoad(scenario)}
              >
                {isLoaded ? "Loaded: restart again" : "Load and restart"}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
