import type { LessonCompletion } from "../../progress/progress-schema";
import { Icon, type IconName } from "../ui/Icon";

type Status = { icon: IconName; text: string };

/** A lesson's state as words and an icon, never colour alone (#76). */
function missionStatus({ completed, total, percentage }: LessonCompletion): Status {
  if (total > 0 && completed >= total) return { icon: "check", text: "Cleared" };
  if (completed === 0) return { icon: "minus", text: "Not started" };
  return { icon: "clock", text: `In progress, ${percentage}%` };
}

export function MissionStatus({ completion }: { completion: LessonCompletion }) {
  const { icon, text } = missionStatus(completion);
  return (
    <span className="inline-flex items-center gap-1 text-caption font-semibold text-ff-text">
      <Icon name={icon} />
      {text}
    </span>
  );
}
