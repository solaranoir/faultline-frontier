import { useEffect, useRef, useState } from "react";

import type { CodingChallenge } from "../../schemas/coding-challenge";
import type { Submission } from "../../schemas/code-runner";
import { describeRunnerError } from "../../runner/runner";
import type { RunnerConfig } from "../../runner/config";
import { CodeEditor } from "./CodeEditor";
import { clearDraft, loadDraft, saveDraft } from "./challenge-drafts";
import { SubmissionResults } from "./SubmissionResults";
import { useSubmission } from "./useSubmission";

export type GradedSubmission = Extract<Submission, { status: "completed" }>;

type Props = {
  challenge: CodingChallenge;
  runnerConfig: RunnerConfig;
  /** Called once for each submission that finishes grading. */
  onGraded?: (submission: GradedSubmission) => void;
};

export function ChallengeWorkspace({ challenge, runnerConfig, onGraded }: Props) {
  const [source, setSource] = useState(
    () => loadDraft(challenge.id) ?? challenge.starterCode
  );
  const { state, submit, reset } = useSubmission(runnerConfig.runner);

  useEffect(() => {
    saveDraft(challenge.id, source);
  }, [challenge.id, source]);

  const reported = useRef<string | null>(null);
  useEffect(() => {
    if (state.phase !== "completed" || state.submission.status !== "completed") return;
    if (reported.current === state.submission.submissionId) return;
    reported.current = state.submission.submissionId;
    onGraded?.(state.submission);
  }, [state, onGraded]);

  const busy = state.phase === "submitting" || state.phase === "pending";
  const canSubmit = runnerConfig.runner !== null && !busy;

  const publicTests = challenge.tests.filter((test) => test.visibility === "public");
  const hiddenCount = challenge.tests.length - publicTests.length;

  const resetToStarter = () => {
    if (
      source !== challenge.starterCode &&
      !window.confirm("Replace your code with the starter code?")
    ) {
      return;
    }
    clearDraft(challenge.id);
    setSource(challenge.starterCode);
    reset();
  };

  return (
    <section aria-label="Coding challenge" className="space-y-8">
      <header className="space-y-3">
        <p className="font-mono text-meta font-medium uppercase text-ff-accent">
          The Proving Grounds
        </p>
        <h1 className="font-display text-lesson-title font-bold text-ff-heading [overflow-wrap:anywhere]">{challenge.title}</h1>
        <p className="max-w-reading text-body text-ff-muted">{challenge.description}</p>
        <ul className="flex flex-wrap gap-2 font-mono text-meta" aria-label="Challenge limits">
          <li className="rounded-full border border-ff-border bg-ff-surface px-3 py-1 capitalize">
            {challenge.difficulty}
          </li>
          <li className="rounded-full border border-ff-border bg-ff-surface px-3 py-1">
            Python {challenge.pythonVersion}
          </li>
          <li className="rounded-full border border-ff-border bg-ff-surface px-3 py-1">
            {challenge.timeLimitSeconds}s time limit
          </li>
          <li className="rounded-full border border-ff-border bg-ff-surface px-3 py-1">
            {challenge.memoryLimitMb} MB memory
          </li>
        </ul>
      </header>

      {runnerConfig.mode === "fake" && (
        <p role="note" className="rounded-control border border-l-4 border-ff-border border-l-ff-warning bg-ff-surface p-3 text-caption">
          <strong>Simulated grader.</strong> Your code is not executed; results are
          generated for development. Add <code># fake-verdict: timeout</code> (or any
          verdict) to preview other outcomes.
        </p>
      )}

      <section aria-labelledby="instructions-heading" className="space-y-3">
        <h2 id="instructions-heading" className="font-display text-section font-bold text-ff-heading">
          Instructions
        </h2>
        <p className="max-w-reading text-body">{challenge.instructions}</p>
      </section>

      <section aria-labelledby="tests-heading" className="space-y-3">
        <h2 id="tests-heading" className="font-display text-section font-bold text-ff-heading">
          Tests
        </h2>
        <ul className="space-y-2">
          {publicTests.map((test) => (
            <li key={test.id} className="rounded-control border border-ff-border bg-ff-surface p-3 text-caption">
              <span className="font-semibold">{test.name}</span>{" "}
              <span className="text-ff-muted">({test.points} pts)</span>
              <p className="mt-1">{test.description}</p>
            </li>
          ))}
        </ul>
        {hiddenCount > 0 && (
          <p className="text-caption text-ff-muted">
            Plus {hiddenCount} hidden {hiddenCount === 1 ? "test" : "tests"}. Hidden
            tests report pass or fail only.
          </p>
        )}
      </section>

      <section aria-labelledby="editor-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="editor-heading" className="font-display text-section font-bold text-ff-heading">
            Your solution
          </h2>
          <p className="text-caption text-ff-muted">
            Saved in this browser as you type. In the editor, Tab indents; press
            Ctrl+M (Ctrl+Shift+M on Mac) to make Tab move focus instead.
          </p>
        </div>

        <CodeEditor
          value={source}
          onChange={setSource}
          label={`Solution code for ${challenge.title}`}
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => submit(challenge.id, source)}
            className="min-h-11 rounded-control border border-ff-accent bg-ff-accent px-5 py-2 font-semibold text-ff-accent-foreground enabled:hover:shadow-[inset_0_0_0_2px_currentColor] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {busy ? "Running tests…" : "Submit solution"}
          </button>
          <button
            type="button"
            onClick={resetToStarter}
            className="min-h-11 rounded-control border border-ff-accent px-4 py-2 font-semibold text-ff-accent hover:shadow-[inset_0_0_0_2px_currentColor]"
          >
            Reset to starter code
          </button>
        </div>

        {runnerConfig.mode === "disabled" && (
          <p className="text-caption text-ff-muted">
            The grader isn't connected yet. You can write and save your solution
            now; submissions open when The Proving Grounds launches.
          </p>
        )}
      </section>

      <div aria-live="polite">
        {state.phase === "submitting" && <p role="status">Submitting…</p>}
        {state.phase === "pending" && (
          <p role="status">
            {state.submission.status === "queued"
              ? "Queued for grading…"
              : "Running tests…"}
          </p>
        )}
        {state.phase === "failed" && (
          <p role="alert" className="rounded-control border-l-4 border-ff-danger bg-ff-surface p-4">

            {describeRunnerError(state.error)}
          </p>
        )}
        {state.phase === "completed" &&
          state.submission.status === "completed" && (
            <SubmissionResults submission={state.submission} challenge={challenge} />
          )}
      </div>
    </section>
  );
}
