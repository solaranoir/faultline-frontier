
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

      <h2 className="font-display text-section font-bold text-ff-heading">
        {simulation.title}
      </h2>

      <p className="text-body text-ff-muted">
        {simulation.description}
      </p>

      <div className="rounded-control border border-ff-border bg-ff-elevated p-4">
        <h3 className="font-semibold">
          Learning objective
        </h3>
        <p className="mt-1 text-caption">

          {simulation.learningObjective}
        </p>
      </div>
    </header>
  );
}

