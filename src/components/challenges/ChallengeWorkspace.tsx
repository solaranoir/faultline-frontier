import { useEffect, useRef, useState } from "react";

import type { CodingChallenge } from "../../schemas/coding-challenge";
import type { Submission } from "../../schemas/code-runner";
import { describeRunnerError } from "../../runner/runner";
import type { RunnerConfig } from "../../runner/config";
import { Button } from "../ui/Button";
import { Callout } from "../ui/Callout";
import { Chip, ChipList } from "../ui/Chip";
import { Icon } from "../ui/Icon";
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
        <ChipList label="Challenge limits">
          {[
            <Chip key="difficulty" srLabel="Difficulty:" className="capitalize">
              {challenge.difficulty}
            </Chip>,
            <Chip key="python" icon="code">Python {challenge.pythonVersion}</Chip>,
            <Chip key="time" icon="clock">{challenge.timeLimitSeconds}s time limit</Chip>,
            <Chip key="memory">{challenge.memoryLimitMb} MB memory</Chip>,
          ]}
        </ChipList>
      </header>

      {runnerConfig.mode === "fake" && (
        <Callout variant="warning" label="Simulated grader" as="div" role="note" className="text-caption">
          <p>
            Your code is not executed; results are generated for development. Add{" "}
            <code># fake-verdict: timeout</code> (or any verdict) to preview other outcomes.
          </p>
        </Callout>
      )}

      <section aria-labelledby="instructions-heading" className="space-y-3">
        <h2 id="instructions-heading" className="font-display text-section font-bold text-ff-heading">
          Instructions
        </h2>
        <p className="max-w-reading text-body [overflow-wrap:anywhere]">{challenge.instructions}</p>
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
          <Button
            disabled={runnerConfig.runner === null}
            loading={busy}
            loadingLabel="Running tests…"
            onClick={() => submit(challenge.id, source)}
          >
            Submit solution
          </Button>
          <Button variant="secondary" icon="reset" onClick={resetToStarter}>
            Reset to starter code
          </Button>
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
          <p role="alert" className="flex items-start gap-2 rounded-control border border-l-4 border-ff-border border-l-ff-danger bg-ff-surface p-4">
            <Icon name="warning" className="mt-1 text-ff-danger" />
            <span>{describeRunnerError(state.error)}</span>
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
