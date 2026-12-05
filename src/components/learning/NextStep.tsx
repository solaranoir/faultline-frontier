import { Link } from "react-router-dom";

import {
  getLessonPath,
  getNextModule,
  type LearningModule,
} from "../../content/registry";
import {
  nextActivityAfter,
  type LessonActivity,
} from "../lessons/lesson-activities";

type Props = {
  module: LearningModule;
  after: LessonActivity["kind"];
};

const buttonClass =
  "inline-flex min-h-11 items-center rounded-control border border-ff-accent bg-ff-accent px-5 py-2.5 font-semibold text-ff-accent-foreground hover:shadow-[inset_0_0_0_2px_currentColor]";

/** Trail order: lesson → simulation → quiz → challenge → next lesson. */
export function NextStep({ module, after }: Props) {
  const activity = nextActivityAfter(module, after);

  if (activity) {
    return (
      <Link to={activity.path} className={buttonClass}>
        Continue to {activity.label}
      </Link>
    );
  }

  const next = getNextModule(module.lesson.slug);

  return next ? (
    <Link to={getLessonPath(next.lesson.slug)} className={buttonClass}>
      Next lesson: {next.lesson.title} →
    </Link>
  ) : (
    <Link to="/" className={buttonClass}>
      Trail complete. Back to all lessons →
    </Link>
  );
}
