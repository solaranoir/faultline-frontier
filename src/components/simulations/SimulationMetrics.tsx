type Props = {
  metrics: Record<string, number>;
};

/** The step's authored metrics as readouts; nothing when the step has none. */
export function SimulationMetrics({ metrics }: Props) {
  const entries = Object.entries(metrics);

  if (entries.length === 0) {
    return null;
  }

  return (
    <section aria-label="Simulation metrics" className="border-t border-ff-code-text/25 pt-4">
      <h2 className="mb-3 font-mono text-meta uppercase">System metrics</h2>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {entries.map(([name, value]) => (
          <div key={name} className="min-w-0 rounded-control border border-ff-code-text/25 p-3">
            <dt className="font-mono text-meta">{name.replaceAll("_", " ")}</dt>
            <dd className="mt-1 font-mono text-2xl font-medium tabular-nums">{value.toLocaleString()}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
