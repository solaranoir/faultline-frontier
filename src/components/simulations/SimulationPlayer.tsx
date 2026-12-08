
import { useState } from "react";
import type { Simulation } from "../../schemas/simulation";
import { SimulationHeader } from "./SimulationHeader";
import { SimulationState } from "./SimulationState";
import { SimulationMetrics } from "./SimulationMetrics";
import { SimulationControls } from "./SimulationControls";
import { ProgressBar } from "../ui/ProgressBar";
import { ActivityShell } from "../activities/ActivityShell";

type Props = {
  simulation: Simulation;
  onComplete?: () => void;
};

export function SimulationPlayer({ simulation, onComplete }: Props) {
  const [position, setPosition] = useState(0);

  const totalSteps = simulation.steps.length;
  const isInitial = position === 0;
  const currentStep = isInitial
    ? undefined
    : simulation.steps[position - 1];

  const state = currentStep?.systemState ?? simulation.initialState;
  const metrics = currentStep?.metrics ?? {};

  const goNext = () => {
    const next = Math.min(position + 1, totalSteps);
    setPosition(next);

    if (next === totalSteps && position < totalSteps) {
      onComplete?.();
    }
  };

  const goBack = () => {
    setPosition((current) => Math.max(current - 1, 0));
  };

  const reset = () => setPosition(0);

  return (
    <ActivityShell name="The Failure Range" icon="relay" detail={simulation.category} label="Simulation player">
      <SimulationHeader simulation={simulation} />

      <div className="flex items-center justify-between font-mono text-meta tabular-nums text-ff-muted">
        <span>
          {isInitial
            ? "Ready to begin"
            : `Step ${position} of ${totalSteps}`}
        </span>
        <span>{Math.round((position / totalSteps) * 100)}%</span>
      </div>

      <ProgressBar
        label="Simulation progress"
        hideLabel
        value={position}
        max={totalSteps}
        valueText={`${position} of ${totalSteps} steps`}
      />

      <SimulationState state={state} isInitial={isInitial}>
        <SimulationMetrics metrics={metrics} />
      </SimulationState>

      {currentStep && (
        <section
          aria-label="Current simulation step"
          className="space-y-3"
        >
          <h2 className="text-card font-semibold">
            {currentStep.title}
          </h2>

          <p className="text-body">
            {currentStep.description}
          </p>

          <div className="rounded-control border-l-4 border-ff-warning bg-ff-elevated p-4">
            <h3 className="font-semibold">
              Why this happens
            </h3>
            <p className="mt-2 text-caption">
              {currentStep.explanation}
            </p>
          </div>
        </section>
      )}

      <SimulationControls
        canGoBack={!isInitial}
        canGoNext={position < totalSteps}
        onBack={goBack}
        onNext={goNext}
        onReset={reset}
      />
    </ActivityShell>
  );
}

