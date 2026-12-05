import { Link, useParams } from "react-router-dom";

import { getLearningModule, getLessonPath } from "../../content/registry";
import { useRunner } from "../../runner/RunnerProvider";
import { ChallengeWorkspace } from "../challenges/ChallengeWorkspace";
import { NotFoundPage } from "./NotFoundPage";
import { NextStep } from "./NextStep";
import { useProgress } from "../../progress/ProgressProvider";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";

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
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <Link
        to={getLessonPath(module.lesson.slug)}
        className="text-caption text-ff-accent underline"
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
          });
        }}
      />

      <NextStep module={module} after="challenge" />
    </main>
  );
}
