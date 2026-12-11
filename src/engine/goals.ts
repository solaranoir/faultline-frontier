import type { LabGoal } from "../schemas/lab";
import type { MetricValues } from "./model";
import type { RunStatus } from "./run";
import type { HostStatus } from "./worker/protocol";

export type GoalOutcome = "met" | "not-met" | "no-data" | "not-evaluated";

/**
 * Goals are judged on the final metrics of a completed run. A metric with
 * no samples is "no-data", never a pass; an unfinished or stopped run is
 * "not-evaluated".
 */
export function evaluateGoal(
  goal: LabGoal,
  metrics: MetricValues,
  status: RunStatus | HostStatus,
): GoalOutcome {
  if (status !== "completed") return "not-evaluated";
  const value = metrics[goal.metric];
  if (value === null || value === undefined) return "no-data";
  const met =
    goal.comparison === "<=" ? value <= goal.value : value >= goal.value;
  return met ? "met" : "not-met";
}
