type Props = {
  label: string;
  unit: string;
  /** One value per sample; null means no data at that sample. */
  values: (number | null)[];
};

const WIDTH = 240;
const HEIGHT = 56;

/** A static line of sampled values. Gaps (no data) break the line. */
export function Sparkline({ label, unit, values }: Props) {
  const known = values.filter((value): value is number => value !== null);
  const latest = values.at(-1) ?? null;
  const max = Math.max(1, ...known);
  const stepX = values.length > 1 ? WIDTH / (values.length - 1) : 0;

  const segments: string[] = [];
  let current: string[] = [];
  values.forEach((value, index) => {
    if (value === null) {
      if (current.length) segments.push(current.join(" "));
      current = [];
      return;
    }
    const x = (index * stepX).toFixed(1);
    const y = (HEIGHT - 2 - (value / max) * (HEIGHT - 4)).toFixed(1);
    current.push(`${x},${y}`);
  });
  if (current.length) segments.push(current.join(" "));

  const withUnit = (value: number) => `${value} ${unit}`.trim();
  const summary =
    known.length === 0
      ? `${label}: no data yet`
      : `${label}: latest ${latest === null ? "no data" : withUnit(latest)}, peak ${withUnit(max)}`;

  return (
    <figure className="rounded-control border border-ff-border bg-ff-surface p-3">
      <figcaption className="flex justify-between text-xs">
        <span className="font-semibold">{label}</span>
        <span className="font-mono tabular-nums text-ff-muted">
          peak {known.length ? withUnit(max) : "—"}
        </span>
      </figcaption>
      <svg
        role="img"
        aria-label={summary}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="mt-2 h-14 w-full"
        preserveAspectRatio="none"
      >
        <line
          x1="0"
          y1={HEIGHT - 1}
          x2={WIDTH}
          y2={HEIGHT - 1}
          stroke="currentColor"
          strokeOpacity="0.3"
        />
        {segments.map((points, index) => (
          <polyline
            key={index}
            points={points}
            fill="none"
            className="stroke-ff-accent"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
    </figure>
  );
}
