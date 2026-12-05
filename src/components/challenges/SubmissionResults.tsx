import type {
  Submission,
  SubmissionVerdict,
  TestOutcome,
} from "../../schemas/code-runner";
import type { CodingChallenge } from "../../schemas/coding-challenge";

const verdictCopy: Record<SubmissionVerdict, { title: string; tone: string }> = {
  accepted: { title: "Accepted: every test passed", tone: "border-emerald-400" },
  rejected: { title: "Not yet: some tests failed", tone: "border-frontier-amber" },
  syntax_error: { title: "Syntax error: no tests ran", tone: "border-red-400" },
  timeout: { title: "Time limit exceeded", tone: "border-red-400" },
  memory_limit: { title: "Memory limit exceeded", tone: "border-red-400" },
  runtime_error: { title: "Your code exited early", tone: "border-red-400" },
  internal_error: {
    title: "The grader had a problem. This attempt doesn't count; please try again.",
    tone: "border-slate-400",
  },
};

const outcomeIcon: Record<TestOutcome, string> = {
  passed: "✓",
  failed: "✗",
  error: "!",
  skipped: "–",
};

type Props = {
  submission: Extract<Submission, { status: "completed" }>;
  challenge: CodingChallenge;
};

export function SubmissionResults({ submission, challenge }: Props) {
  const copy = verdictCopy[submission.verdict];
  const testName = (testId: string) =>
    challenge.tests.find((test) => test.testId === testId)?.name ?? testId;

  const hasOutput =
    submission.output.stdout.length > 0 || submission.output.stderr.length > 0;

  return (
    <section
      aria-labelledby="results-heading"
      className={`space-y-5 rounded-xl border-l-4 bg-frontier-panel p-5 ${copy.tone}`}
    >
      <div className="space-y-1">
        <h2 id="results-heading" className="text-xl font-bold">
          {copy.title}
        </h2>
        {submission.verdict !== "internal_error" && (
          <p className="text-frontier-text/80">
            Score {submission.score}% · {submission.pointsEarned} of{" "}
            {submission.pointsPossible} points
          </p>
        )}
      </div>

      {submission.message && (
        <pre
          tabIndex={0}
          className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-black/40 p-3 text-sm"
        >
          {submission.message}
        </pre>
      )}

      {submission.tests.length > 0 && (
        <ul aria-label="Test results" className="space-y-2">
          {submission.tests.map((test) => (
            <li
              key={test.testId}
              className="rounded-lg border border-white/10 p-3"
            >
              <p className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">
                  <span aria-hidden="true">{outcomeIcon[test.outcome]} </span>
                  {test.visibility === "hidden" ? "Hidden test" : testName(test.testId)}
                  <span className="sr-only">: {test.outcome}</span>
                </span>
                <span className="text-sm text-frontier-text/70">
                  {test.pointsEarned}/{test.pointsPossible} pts
                </span>
              </p>
              {test.visibility === "public" && test.message && (
                <pre
                  tabIndex={0}
                  className="mt-2 overflow-x-auto whitespace-pre-wrap rounded bg-black/40 p-2 text-sm"
                >
                  {test.message}
                </pre>
              )}
            </li>
          ))}
        </ul>
      )}

      {hasOutput && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold">
            Program output{submission.output.truncated ? " (truncated)" : ""}
          </summary>
          <pre
            tabIndex={0}
            className="mt-2 max-h-64 overflow-auto rounded-lg bg-black/40 p-3 text-sm"
          >
            {submission.output.stdout}
            {submission.output.stderr}
          </pre>
        </details>
      )}
    </section>
  );
}
