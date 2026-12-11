import { Link } from "react-router-dom";

import { expeditionsForLesson, getExpeditionPath } from "../../content/expeditions/catalog";
import { getLessonPath, getNextModule, getPreviousModule, type LearningModule } from "../../content/registry";
import { Icon } from "../ui/Icon";

const LINK = "inline-flex min-h-11 items-center gap-2 text-ff-accent underline hover:decoration-2 [overflow-wrap:anywhere]";

/**
 * Previous and next lessons in trail order (#99). The first lesson has no
 * previous link; the last one returns to the trail. Expedition links stay.
 */
export function MissionNav({ module }: { module: LearningModule }) {
  const previous = getPreviousModule(module.lesson.slug);
  const next = getNextModule(module.lesson.slug);
  return (
    <nav aria-label="Lesson navigation" className="space-y-4">
      {expeditionsForLesson(module.lesson.slug).map((link) => (
        <p key={link.id}>
          <Link to={getExpeditionPath(link)} className="inline-flex min-h-11 items-center text-ff-accent hover:underline">
            Put this lesson to work: {link.title} (Frontier Expedition) →
          </Link>
        </p>
      ))}
      <div className="flex flex-wrap justify-between gap-x-6 gap-y-2">
        {previous ? (
          <Link to={getLessonPath(previous.lesson.slug)} className={LINK}>
            <Icon name="arrow" className="rotate-180" /> Previous lesson: {previous.lesson.title}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link to={getLessonPath(next.lesson.slug)} className={LINK}>
            Next lesson: {next.lesson.title} <Icon name="arrow" />
          </Link>
        ) : (
          <Link to="/" className={LINK}>
            Trail complete. Back to all lessons <Icon name="arrow" />
          </Link>
        )}
      </div>
    </nav>
  );
}
