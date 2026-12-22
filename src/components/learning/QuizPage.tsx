import { Navigate, useParams } from "react-router-dom";
import { QuizPlayer } from "../quizzes/QuizPlayer";
import { answerDetail } from "../quizzes/quiz-utils";
import { getLearningModule, getLessonPath } from "../../content/catalog";
import { NotFoundPage } from "./NotFoundPage";
import { MissionWorkspace } from "../workspace/MissionWorkspace";
import { useProgress } from "../../progress/ProgressProvider";
import { NextStep } from "./NextStep";
import { ModuleBody } from "./ModuleBody";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";

export function QuizPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const { recordQuizAttempt } = useProgress();

  useDocumentTitle(
    module?.quiz ? `Knowledge Check: ${module.lesson.title}` : NOT_FOUND_TITLE,
  );

  if (!module) {
    return <NotFoundPage />;
  }
  if (!module.quiz) {
    // A lesson without this activity falls back to its Field Manual (#86).
    return <Navigate to={getLessonPath(module.lesson.slug)} replace />;
  }

  return (
    <MissionWorkspace
      module={module}
      active="quiz"
      width="reading"
      breadcrumb={[
        { label: "Trail", to: "/" },
        { label: module.lesson.title, to: getLessonPath(module.lesson.slug) },
        { label: "Knowledge Check" },
      ]}
    >
      <ModuleBody slug={module.lesson.slug}>
        {(loaded) =>
          loaded.quiz && (
            <>
              <QuizPlayer
                key={loaded.quiz.id}
                quiz={loaded.quiz}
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
            </>
          )
        }
      </ModuleBody>
    </MissionWorkspace>
  );
}
