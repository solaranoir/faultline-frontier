
import { Link, useParams } from "react-router-dom";
import { QuizPlayer } from "../quizzes/QuizPlayer";
import {
  getLearningModule,
  getLessonPath,
} from "../../content/registry";
import { NotFoundPage } from "./NotFoundPage";
import { useProgress } from "../../progress/ProgressProvider";
import { NextStep } from "./NextStep";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";

export function QuizPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const { recordQuizAttempt } = useProgress();

  useDocumentTitle(module?.quiz ? `Knowledge Check: ${module.lesson.title}` : NOT_FOUND_TITLE);

  if (!module?.quiz) {
    return <NotFoundPage />;
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <Link
        to={getLessonPath(module.lesson.slug)}
        className="text-caption text-ff-accent underline"
      >
        Back to lesson
      </Link>

      <QuizPlayer
        key={module.quiz.id}
        quiz={module.quiz}
        onSubmit={(result) =>
          recordQuizAttempt(module.lesson.slug, {
            score: result.score,
            passed: result.passed,
            completedAt: new Date().toISOString(),
          })
        }
      />

      <NextStep module={module} after="quiz" />
    </main>
  );
}

