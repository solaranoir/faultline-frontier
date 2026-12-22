import { Navigate, useParams } from "react-router-dom";

import { getLearningModule, getLessonPath } from "../../content/catalog";
import { useRunner } from "../../runner/RunnerProvider";
import { ChallengeWorkspace } from "../challenges/ChallengeWorkspace";
import { NotFoundPage } from "./NotFoundPage";
import { MissionWorkspace } from "../workspace/MissionWorkspace";
import { NextStep } from "./NextStep";
import { ModuleBody } from "./ModuleBody";
import { useProgress } from "../../progress/ProgressProvider";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";

export function ChallengePage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const runnerConfig = useRunner();
  const { recordChallengeAttempt } = useProgress();

  useDocumentTitle(
    module?.challenge
      ? `The Proving Grounds: ${module.lesson.title}`
      : NOT_FOUND_TITLE,
  );

  if (!module) {
    return <NotFoundPage />;
  }
  if (!module.challenge) {
    // A lesson without this activity falls back to its Field Manual (#86).
    return <Navigate to={getLessonPath(module.lesson.slug)} replace />;
  }

  return (
    <MissionWorkspace
      module={module}
      active="challenge"
      width="standard"
      breadcrumb={[
        { label: "Trail", to: "/" },
        { label: module.lesson.title, to: getLessonPath(module.lesson.slug) },
        { label: "The Proving Grounds" },
      ]}
    >
      <ModuleBody slug={module.lesson.slug}>
        {(loaded) =>
          loaded.challenge && (
            <>
              <ChallengeWorkspace
                key={loaded.challenge.id}
                challenge={loaded.challenge}
                runnerConfig={runnerConfig}
                onGraded={(submission) => {
                  // A platform failure is not the learner's attempt.
                  if (submission.verdict === "internal_error") return;
                  recordChallengeAttempt(module.lesson.slug, {
                    score: submission.score,
                    passed: submission.verdict === "accepted",
                    verdict: submission.verdict,
                    completedAt: submission.completedAt,
                    tests: Object.fromEntries(
                      submission.tests.map((test) => [
                        test.testId,
                        test.outcome,
                      ]),
                    ),
                  });
                }}
              />

              <NextStep module={module} after="challenge" />
            </>
          )
        }
      </ModuleBody>
    </MissionWorkspace>
  );
}
