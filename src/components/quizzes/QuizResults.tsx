
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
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

        <h2 className="mt-2 font-mono text-3xl font-medium tabular-nums">
          {result.score}%
        </h2>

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
            <p className="inline-flex items-center gap-2 font-semibold">
              <Icon
                name={question.correct ? "check" : "cross"}
                className={question.correct ? "text-ff-success" : "text-ff-danger"}
              />
              Question {index + 1}:{" "}
              {question.correct ? "Correct" : "Incorrect"}
            </p>

            <p className="mt-2 text-caption">
              {question.explanation}
            </p>
          </article>
        ))}
      </div>

      <Button icon="reset" onClick={onRetry}>
        Retry quiz
      </Button>
    </section>
  );
}

