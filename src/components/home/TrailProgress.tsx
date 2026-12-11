import type { TrailProgressSummary } from "../../home/selectors";
import { ProgressBar } from "../ui/ProgressBar";

/**
 * How much of the whole trail is cleared (#75). Counts every lesson whatever
 * the filters show, and the visible text is the bar's value text, so the two
 * always agree.
 */
export function TrailProgress({ summary }: { summary: TrailProgressSummary }) {
  const { cleared, total, percentage } = summary;
  return (
    <div className="space-y-2">
      <ProgressBar
        label="Trail completion"
        value={cleared}
        max={total}
        valueText={`${percentage}%`}
      />
      <p className="text-caption text-ff-muted">
        {cleared} of {total} lessons fully cleared
      </p>
    </div>
  );
}
