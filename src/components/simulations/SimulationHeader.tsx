
import type { Simulation } from "../../schemas/simulation";

type Props = {
  simulation: Simulation;
};

export function SimulationHeader({ simulation }: Props) {
  return (
    <header className="space-y-3">
      <p className="font-mono text-meta font-medium uppercase text-ff-accent">
        The Failure Range / {simulation.category}
      </p>

      <h1 className="font-display text-section font-bold text-ff-heading">
        {simulation.title}
      </h1>

      <p className="text-body text-ff-muted">
        {simulation.description}
      </p>

      <div className="rounded-control border border-ff-border bg-ff-elevated p-4">
        <h2 className="font-semibold">
          Learning objective
        </h2>
        <p className="mt-1 text-caption">
          {simulation.learningObjective}
        </p>
      </div>
    </header>
  );
}

