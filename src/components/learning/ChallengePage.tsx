import { Link, useParams } from "react-router-dom";

import { getLearningModule, getLessonPath } from "../../content/registry";
import { useRunner } from "../../runner/RunnerProvider";
import { ChallengeWorkspace } from "../challenges/ChallengeWorkspace";
import { NotFoundPage } from "./NotFoundPage";
import { NextStep } from "./NextStep";
import { useProgress } from "../../progress/ProgressProvider";

export function ChallengePage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const runnerConfig = useRunner();
  const { recordChallengeAttempt } = useProgress();

  if (!module?.challenge) {
    return <NotFoundPage />;
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <Link
        to={getLessonPath(module.lesson.slug)}
        className="text-sm text-teal-400 underline"
      >
        Back to lesson
      </Link>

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
    </main>
  );
}
