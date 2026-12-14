import type { GoalOutcome } from "../../engine/goals";
import { Icon } from "../ui/Icon";

const OUTCOME_TEXT: Record<GoalOutcome, string> = {
  met: "Met",
  "not-met": "Not met",
  "no-data": "No data: nothing to measure",
  "not-evaluated": "Not judged yet",
};

/** Icons repeat the outcome text; they are never the only signal. */
export function GoalOutcomeLabel({ outcome }: { outcome: GoalOutcome }) {
  return (
    <span className="inline-flex items-center gap-1 font-semibold">
      {outcome === "met" && <Icon name="check" className="text-ff-success" />}
      {outcome === "not-met" && <Icon name="cross" className="text-ff-danger" />}
      {OUTCOME_TEXT[outcome]}
    </span>
  );
}
