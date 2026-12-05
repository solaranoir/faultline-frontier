
import type { QuizResult } from "./quiz-utils";

type Props = {
  result: QuizResult;
  onRetry: () => void;
};

export function QuizResults({
  result,
  onRetry,
}: Props) {
  return (
    <section
      aria-label="Quiz results"
      aria-live="polite"
      className="space-y-5 rounded-panel border border-ff-border bg-ff-elevated p-5 sm:p-6"
    >
      <div>
        <p className="font-mono text-meta uppercase text-ff-muted">
          Assessment complete
        </p>

        <h3 className="mt-2 font-mono text-3xl font-medium tabular-nums">
          {result.score}%
        </h3>

        <p className="mt-2 font-semibold">
          {result.passed
            ? "Passed. Well done, explorer."
            : "Not quite. Review the feedback and try again."}
        </p>

        <p className="mt-1 text-caption text-ff-muted">
          {result.earnedPoints} of {result.possiblePoints} points
        </p>
      </div>

      <div className="space-y-3">
        {result.questions.map((question, index) => (
          <article
            key={question.questionId}
            className="rounded-control border border-ff-border p-4"
          >
            <p className="font-semibold">
              Question {index + 1}:{" "}
              {question.correct ? "Correct" : "Incorrect"}
            </p>

            <p className="mt-2 text-caption">
              {question.explanation}
            </p>
          </article>
        ))}
      </div>

      <button
        type="button"
        onClick={onRetry}
        className="min-h-11 rounded-control border border-ff-accent bg-ff-accent px-5 py-2 font-semibold text-ff-accent-foreground hover:shadow-[inset_0_0_0_2px_currentColor]"

      >
        Retry quiz
      </button>
    </section>
  );
}

