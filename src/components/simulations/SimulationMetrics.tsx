
type Props = {
  metrics: Record<string, number>;
};

export function SimulationMetrics({ metrics }: Props) {
  const entries = Object.entries(metrics);

  if (entries.length === 0) {
    return null;
  }

  return (
    <section aria-label="Simulation metrics">
      <h3 className="mb-3 text-card font-semibold">
        System metrics
      </h3>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {entries.map(([name, value]) => (
          <div
            key={name}
            className="min-w-0 rounded-control border border-ff-border bg-ff-elevated p-4"
          >
            <dt className="font-mono text-meta text-ff-muted">
              {name.replaceAll("_", " ")}
            </dt>
            <dd className="mt-2 font-mono text-2xl font-medium tabular-nums">

              {value.toLocaleString()}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

