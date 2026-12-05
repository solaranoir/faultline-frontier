import type {
  Submission,
  SubmissionVerdict,
  TestOutcome,
} from "../../schemas/code-runner";
import type { CodingChallenge } from "../../schemas/coding-challenge";
import { Icon, type IconName } from "../ui/Icon";

/** The title carries the verdict; the edge colour and icon repeat it. */
const verdictCopy: Record<
  SubmissionVerdict,
  { title: string; tone: string; icon: IconName; iconTone: string }
> = {
  accepted: { title: "Accepted: every test passed", tone: "border-l-ff-success", icon: "check", iconTone: "text-ff-success" },
  rejected: { title: "Not yet: some tests failed", tone: "border-l-ff-warning", icon: "warning", iconTone: "text-ff-warning" },
  syntax_error: { title: "Syntax error: no tests ran", tone: "border-l-ff-danger", icon: "cross", iconTone: "text-ff-danger" },
  timeout: { title: "Time limit exceeded", tone: "border-l-ff-danger", icon: "clock", iconTone: "text-ff-danger" },
  memory_limit: { title: "Memory limit exceeded", tone: "border-l-ff-danger", icon: "cross", iconTone: "text-ff-danger" },
  runtime_error: { title: "Your code exited early", tone: "border-l-ff-danger", icon: "cross", iconTone: "text-ff-danger" },
  internal_error: {
    title: "The grader had a problem. This attempt doesn't count; please try again.",
    tone: "border-l-ff-muted",
    icon: "info",
    iconTone: "text-ff-muted",
  },
};

/** Decorative: the outcome is also given as text. */
const outcomeIcon: Record<TestOutcome, { name: IconName; tone: string }> = {
  passed: { name: "check", tone: "text-ff-success" },
  failed: { name: "cross", tone: "text-ff-danger" },
  error: { name: "warning", tone: "text-ff-warning" },
  skipped: { name: "minus", tone: "text-ff-muted" },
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
      className={`space-y-5 rounded-panel border border-l-4 border-ff-border bg-ff-surface p-5 ${copy.tone}`}
    >
      <div className="space-y-1">
        <h2 id="results-heading" className="flex items-start gap-2 font-display text-section font-bold text-ff-heading">
          <Icon name={copy.icon} className={`mt-[0.2em] ${copy.iconTone}`} />
          <span>{copy.title}</span>
        </h2>
        {submission.verdict !== "internal_error" && (
          <p className="text-ff-muted">
            Score {submission.score}% · {submission.pointsEarned} of{" "}
            {submission.pointsPossible} points
          </p>
        )}
      </div>

      {submission.message && (
        <pre
          tabIndex={0}
          className="overflow-x-auto whitespace-pre-wrap rounded-control bg-ff-code-surface p-3 font-mono text-code text-ff-code-text"
        >
          {submission.message}
        </pre>
      )}

      {submission.tests.length > 0 && (
        <ul aria-label="Test results" className="space-y-2">
          {submission.tests.map((test) => (
            <li
              key={test.testId}
              className="rounded-control border border-ff-border p-3"
            >
              <p className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-semibold">
                  <Icon
                    name={outcomeIcon[test.outcome].name}
                    className={outcomeIcon[test.outcome].tone}
                  />
                  {test.visibility === "hidden" ? "Hidden test" : testName(test.testId)}
                  <span className="sr-only">: {test.outcome}</span>
                </span>
                <span className="font-mono text-meta tabular-nums text-ff-muted">
                  {test.pointsEarned}/{test.pointsPossible} pts
                </span>
              </p>
              {test.visibility === "public" && test.message && (
                <pre
                  tabIndex={0}
                  className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-control bg-ff-code-surface p-2 font-mono text-code text-ff-code-text"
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
          <summary className="cursor-pointer text-caption font-semibold">
            Program output{submission.output.truncated ? " (truncated)" : ""}
          </summary>
          <pre
            tabIndex={0}
            className="mt-2 max-h-64 overflow-auto rounded-control bg-ff-code-surface p-3 font-mono text-code text-ff-code-text"
          >
            {submission.output.stdout}
            {submission.output.stderr}
          </pre>
        </details>
      )}
    </section>
  );
}
