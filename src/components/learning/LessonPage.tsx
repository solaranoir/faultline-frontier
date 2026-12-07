
import { Link, useParams } from "react-router-dom";
import { expeditionsForLesson, getExpeditionPath } from "../../content/expeditions/catalog";
import { LessonViewer } from "../lessons/LessonViewer";
import {
  getLearningModule,
  getLessonPath,
  getModuleActivities,
  getNextModule,
} from "../../content/registry";
import { useProgress } from "../../progress/ProgressProvider";
import { getLessonCompletion } from "../../progress/progress-schema";
import { buildLessonActivities } from "../lessons/lesson-activities";
import { NotFoundPage } from "./NotFoundPage";
import { LessonProgress } from "./LessonProgress";

export function LessonPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const { getLessonProgress } = useProgress();

  if (!module) {
    return <NotFoundPage />;
  }

  const next = getNextModule(module.lesson.slug);
  const has = getModuleActivities(module);
  const completion = getLessonCompletion(
    getLessonProgress(module.lesson.slug),
    has
  );

  return (
    <LessonViewer
      lesson={module.lesson}
      activities={buildLessonActivities(module, completion)}
      progress={<LessonProgress slug={module.lesson.slug} {...has} />}
      footer={
        <nav aria-label="Lesson navigation" className="space-y-2">
          {expeditionsForLesson(module.lesson.slug).map((link) => (
            <p key={link.id}>
              <Link
                to={getExpeditionPath(link)}
                className="inline-flex min-h-11 items-center text-frontier-teal hover:underline"
              >
                Put this lesson to work: {link.title} (Frontier Expedition) →
              </Link>
            </p>
          ))}
          {next ? (
            <Link
              to={getLessonPath(next.lesson.slug)}
              className="text-frontier-teal hover:underline"
            >
              Next lesson: {next.lesson.title} →
            </Link>
          ) : (
            <Link to="/" className="text-frontier-teal hover:underline">
              Trail complete. Back to all lessons →
            </Link>
          )}
        </nav>
      }
    />
  );
}

