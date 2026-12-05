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
        <p className="text-sm font-semibold uppercase tracking-widest text-frontier-amber">
          The Proving Grounds
        </p>
        <h1 className="text-3xl font-bold">{challenge.title}</h1>
        <p className="text-frontier-text/80">{challenge.description}</p>
        <ul className="flex flex-wrap gap-2 text-sm" aria-label="Challenge limits">
          <li className="rounded-full bg-frontier-panel px-3 py-1 capitalize">
            {challenge.difficulty}
          </li>
          <li className="rounded-full bg-frontier-panel px-3 py-1">
            Python {challenge.pythonVersion}
          </li>
          <li className="rounded-full bg-frontier-panel px-3 py-1">
            {challenge.timeLimitSeconds}s time limit
          </li>
          <li className="rounded-full bg-frontier-panel px-3 py-1">
            {challenge.memoryLimitMb} MB memory
          </li>
        </ul>
      </header>

      {runnerConfig.mode === "fake" && (
        <p role="note" className="rounded-lg border border-frontier-amber/60 bg-frontier-panel p-3 text-sm">
          <strong>Simulated grader.</strong> Your code is not executed; results are
          generated for development. Add <code># fake-verdict: timeout</code> (or any
          verdict) to preview other outcomes.
        </p>
      )}

      <section aria-labelledby="instructions-heading" className="space-y-3">
        <h2 id="instructions-heading" className="text-xl font-semibold">
          Instructions
        </h2>
        <p className="leading-7 text-frontier-text/90">{challenge.instructions}</p>
      </section>

      <section aria-labelledby="tests-heading" className="space-y-3">
        <h2 id="tests-heading" className="text-xl font-semibold">
          Tests
        </h2>
        <ul className="space-y-2">
          {publicTests.map((test) => (
            <li key={test.id} className="rounded-lg bg-frontier-panel p-3 text-sm">
              <span className="font-semibold">{test.name}</span>{" "}
              <span className="text-frontier-text/70">({test.points} pts)</span>
              <p className="mt-1 text-frontier-text/80">{test.description}</p>
            </li>
          ))}
        </ul>
        {hiddenCount > 0 && (
          <p className="text-sm text-frontier-text/70">
            Plus {hiddenCount} hidden {hiddenCount === 1 ? "test" : "tests"}. Hidden
            tests report pass or fail only.
          </p>
        )}
      </section>

      <section aria-labelledby="editor-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="editor-heading" className="text-xl font-semibold">
            Your solution
          </h2>
          <p className="text-xs text-frontier-text/70">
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
            className="rounded-lg bg-amber-500 px-5 py-2 font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Running tests…" : "Submit solution"}
          </button>
          <button
            type="button"
            onClick={resetToStarter}
            className="rounded-lg border border-slate-500 px-4 py-2"
          >
            Reset to starter code
          </button>
        </div>

        {runnerConfig.mode === "disabled" && (
          <p className="text-sm text-frontier-text/80">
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
          <p role="alert" className="rounded-lg border-l-4 border-red-400 bg-frontier-panel p-4">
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
