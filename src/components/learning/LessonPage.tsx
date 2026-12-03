
import { Link, useParams } from "react-router-dom";
import { LessonViewer } from "../lessons/LessonViewer";
import {
  getLearningModule,
  getLessonPath,
  getNextModule,
} from "../../content/registry";
import { NotFoundPage } from "./NotFoundPage";
import { LessonProgress } from "./LessonProgress";

export function LessonPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;

  if (!module) {
    return <NotFoundPage />;
  }

  const next = getNextModule(module.lesson.slug);

  return (
    <LessonViewer
      lesson={module.lesson}
      availableActivities={{
        simulation: Boolean(module.simulation),
        quiz: Boolean(module.quiz),
        challenge: Boolean(module.challenge),
      }}
      progress={
        <LessonProgress
          slug={module.lesson.slug}
          hasSimulation={Boolean(module.simulation)}
          hasQuiz={Boolean(module.quiz)}
        />
      }
      footer={
        <nav aria-label="Lesson navigation">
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

