import { useId } from "react";

type ProgressBarProps = {
  /** Accessible name, also shown above the bar unless `hideLabel`. */
  label: string;
  /** Real counts only: never pass an estimate. */
  value: number;
  max: number;
  /** Visible and announced value, e.g. "3 of 34 lessons". Defaults to a percentage. */
  valueText?: string;
  hideLabel?: boolean;
  className?: string;
};

/**
 * A native <progress> with a name and value text. The track carries a
 * border outline (see src/index.css) because the track colour alone is
 * below 3:1 against the page in both themes.
 */
export function ProgressBar({
  label,
  value,
  max,
  valueText,
  hideLabel = false,
  className = "",
}: ProgressBarProps) {
  const id = useId();
  const safeMax = max > 0 ? max : 1;
  const clamped = Math.min(Math.max(value, 0), safeMax);
  const text = valueText ?? `${Math.round((clamped / safeMax) * 100)}%`;

  return (
    <div className={`space-y-1 ${className}`}>
      <div
        className={`flex items-baseline justify-between gap-3 text-caption ${hideLabel ? "sr-only" : ""}`}
      >
        <span id={`${id}-label`}>{label}</span>
        <span className="font-mono tabular-nums text-ff-muted">{text}</span>
      </div>
      <progress
        aria-labelledby={`${id}-label`}
        aria-valuetext={text}
        value={clamped}
        max={safeMax}
        className="block w-full"
      />
    </div>
  );
}
