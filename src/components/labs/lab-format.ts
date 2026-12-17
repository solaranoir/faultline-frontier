import type { MetricSpec, MetricValues } from "../../engine/model";
import type { HostStatus, RunSnapshot } from "../../engine/worker/protocol";

export function formatValue(value: number | null, unit: string): string {
  if (value === null) return "no data";
  if (unit === "%") return `${value}%`;
  return unit ? `${value} ${unit}` : String(value);
}

export function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

export const reading = (spec: MetricSpec, metrics: MetricValues) => formatValue(metrics[spec.id] ?? null, spec.unit);

export function describe(snapshot: RunSnapshot, highlights: MetricSpec[], prefix: string): string {
  const readings = highlights.map((spec) => `${spec.label} ${reading(spec, snapshot.metrics)}`).join(", ");
  return `${prefix} at ${seconds(snapshot.nowMs)}: ${readings}.`;
}

export const STATUS_TEXT: Record<HostStatus, string> = {
  idle: "Preparing",
  ready: "Ready",
  running: "Running",
  paused: "Paused",
  completed: "Finished",
  cancelled: "Cancelled",
  "budget-exhausted": "Stopped: simulation budget exhausted",
  error: "Stopped: error",
};

/** Shared button looks, so every control in the lab reads as one set. */
export const BUTTON = {
  primary:
    "min-h-11 rounded-control border border-ff-accent bg-ff-accent px-4 py-2 font-semibold text-ff-accent-foreground enabled:hover:shadow-[inset_0_0_0_2px_currentColor] disabled:cursor-not-allowed disabled:opacity-55",
  secondary:
    "min-h-11 rounded-control border border-ff-accent px-3 py-2 font-semibold text-ff-accent enabled:hover:shadow-[inset_0_0_0_2px_currentColor] disabled:cursor-not-allowed disabled:opacity-55",
  select: "min-h-11 rounded-control border border-ff-border bg-ff-elevated px-2 py-1.5 text-control disabled:cursor-not-allowed disabled:opacity-55",
} as const;

export const SECTION_HEADING = "font-display text-section font-bold text-ff-heading";
