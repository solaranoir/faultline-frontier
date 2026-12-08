import { useParams } from "react-router-dom";

import { getLearningModule, getLessonPath } from "../../content/registry";
import { useRunner } from "../../runner/RunnerProvider";
import { ChallengeWorkspace } from "../challenges/ChallengeWorkspace";
import { NotFoundPage } from "./NotFoundPage";
import { NextStep } from "./NextStep";
import { useProgress } from "../../progress/ProgressProvider";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";
import { PageMain } from "../ui/layout";
import { Breadcrumb } from "../ui/Breadcrumb";

export function ChallengePage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const runnerConfig = useRunner();
  const { recordChallengeAttempt } = useProgress();

  useDocumentTitle(module?.challenge ? `The Proving Grounds: ${module.lesson.title}` : NOT_FOUND_TITLE);

  if (!module?.challenge) {
    return <NotFoundPage />;
  }

  return (
    <PageMain width="standard" className="space-y-6">
      <Breadcrumb
        items={[
          { label: "Trail", to: "/" },
          { label: module.lesson.title, to: getLessonPath(module.lesson.slug) },
          { label: "The Proving Grounds" },
        ]}
      />

      <ChallengeWorkspace
        key={module.challenge.id}
        challenge={module.challenge}
        runnerConfig={runnerConfig}
        onGraded={(submission) => {
          // A platform failure is not the learner's attempt.
          if (submission.verdict === "internal_error") return;
          recordChallengeAttempt(module.lesson.slug, {
            score: submission.score,
            passed: submission.verdict === "accepted",
            verdict: submission.verdict,
            completedAt: submission.completedAt,
            tests: Object.fromEntries(submission.tests.map((test) => [test.testId, test.outcome])),
          });
        }}
      />

      <NextStep module={module} after="challenge" />
    </PageMain>
  );
}
