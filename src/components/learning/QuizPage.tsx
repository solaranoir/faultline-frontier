
import { Link, useParams } from "react-router-dom";
import { QuizPlayer } from "../quizzes/QuizPlayer";
import { answerDetail } from "../quizzes/quiz-utils";
import {
  getLearningModule,
  getLessonPath,
} from "../../content/registry";
import { NotFoundPage } from "./NotFoundPage";
import { useProgress } from "../../progress/ProgressProvider";
import { NextStep } from "./NextStep";

export function QuizPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const { recordQuizAttempt } = useProgress();

  if (!module?.quiz) {
    return <NotFoundPage />;
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <Link
        to={getLessonPath(module.lesson.slug)}
        className="text-sm text-teal-400 underline"
      >
        Back to lesson
      </Link>

      <QuizPlayer
        key={module.quiz.id}
        quiz={module.quiz}
        onSubmit={(result, answers) =>
          recordQuizAttempt(module.lesson.slug, {
            score: result.score,
            passed: result.passed,
            completedAt: new Date().toISOString(),
            answers: answerDetail(result, answers),
          })
        }
      />

      <NextStep module={module} after="quiz" />
    </main>
  );
}

