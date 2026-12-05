type Props = {
  state: string;
  isInitial: boolean;
};

export function SimulationState({
  state,
  isInitial,
}: Props) {
  return (
    <section
      aria-label="System state"
      className="rounded-panel border border-ff-border bg-ff-elevated p-5"
    >
      <p className="font-mono text-meta uppercase text-ff-muted">
        {isInitial ? "Initial system state" : "Current system state"}
      </p>

      <p
        data-testid="system-state"
        className="mt-2 font-mono text-xl font-medium text-ff-accent"

      >
        {state}
      </p>
    </section>
  );
}

