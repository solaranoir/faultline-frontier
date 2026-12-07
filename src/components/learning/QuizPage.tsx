
import { useParams } from "react-router-dom";
import { QuizPlayer } from "../quizzes/QuizPlayer";
import { answerDetail } from "../quizzes/quiz-utils";
import {
  getLearningModule,
  getLessonPath,
} from "../../content/registry";
import { NotFoundPage } from "./NotFoundPage";
import { useProgress } from "../../progress/ProgressProvider";
import { NextStep } from "./NextStep";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";
import { PageMain } from "../ui/layout";
import { Breadcrumb } from "../ui/Breadcrumb";

export function QuizPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const { recordQuizAttempt } = useProgress();

  useDocumentTitle(module?.quiz ? `Knowledge Check: ${module.lesson.title}` : NOT_FOUND_TITLE);

  if (!module?.quiz) {
    return <NotFoundPage />;
  }

  return (
    <PageMain width="reading" className="space-y-6">
      <Breadcrumb
        items={[
          { label: "Trail", to: "/" },
          { label: module.lesson.title, to: getLessonPath(module.lesson.slug) },
          { label: "Knowledge Check" },
        ]}
      />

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
    </PageMain>
  );
}

