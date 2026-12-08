import { completionStatus, STATUS_LABELS, type CompletionStatus } from "../../home/catalog-filters";
import type { LessonCompletion } from "../../progress/progress-schema";
import { Icon, type IconName } from "../ui/Icon";

const ICONS: Record<CompletionStatus, IconName> = {
  "not-started": "minus",
  "in-progress": "clock",
  cleared: "check",
};

/** A lesson's state as words and an icon, never colour alone (#76). */
export function MissionStatus({ completion }: { completion: LessonCompletion }) {
  const status = completionStatus(completion);
  const text =
    status === "in-progress" ? `${STATUS_LABELS[status]}, ${completion.percentage}%` : STATUS_LABELS[status];
  return (
    <span className="inline-flex items-center gap-1 text-caption font-semibold text-ff-text">
      <Icon name={ICONS[status]} />
      {text}
    </span>
  );
}
