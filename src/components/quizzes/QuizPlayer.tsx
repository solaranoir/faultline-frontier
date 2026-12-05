
import { useState } from "react";
import type { Quiz } from "../../schemas/quiz";
import { QuizQuestion } from "./QuizQuestion";
import { QuizResults } from "./QuizResults";
import {
  gradeQuiz,
  type Answer,
  type Answers,
  type QuizResult,
} from "./quiz-utils";

type Props = {
  quiz: Quiz;
  onSubmit?: (result: QuizResult) => void;
};

export function QuizPlayer({ quiz, onSubmit }: Props) {
  const [answers, setAnswers] = useState<Answers>({});
  const [result, setResult] = useState<QuizResult | null>(
    null
  );

  const answeredCount = quiz.questions.filter(
    (question) => {
      const answer = answers[question.id];

      if (typeof answer === "boolean") return true;
      if (typeof answer === "string") return answer.length > 0;
      if (Array.isArray(answer)) return answer.length > 0;

      return false;
    }
  ).length;

  const allAnswered = answeredCount === quiz.questions.length;

  const updateAnswer = (
    questionId: string,
    answer: Answer
  ) => {
    setAnswers((current) => ({
      ...current,
      [questionId]: answer,
    }));
  };

  const submit = (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!allAnswered || result !== null) return;

    const graded = gradeQuiz(quiz, answers);
    setResult(graded);
    onSubmit?.(graded);
  };

  const retry = () => {
    setAnswers({});
    setResult(null);
  };

  return (
    <section
      aria-label="Knowledge check"
      className="space-y-6 rounded-panel border border-ff-border bg-ff-surface p-5 [overflow-wrap:anywhere] sm:p-6"
    >
      <header className="space-y-3">
        <p className="font-mono text-meta font-medium uppercase text-ff-accent">
          Knowledge Check
        </p>

        <h2 className="font-display text-section font-bold text-ff-heading">
          {quiz.title}
        </h2>

        <p className="text-body text-ff-muted">
          {quiz.description}
        </p>

        <p className="text-caption text-ff-muted">
          Passing score: {quiz.passingScore}%
        </p>
      </header>

      {result ? (
        <QuizResults result={result} onRetry={retry} />
      ) : (
        <form onSubmit={submit} className="space-y-6">
          <p className="text-caption text-ff-muted">
            {answeredCount} of {quiz.questions.length} answered
          </p>

          {quiz.questions.map((question, index) => (
            <QuizQuestion
              key={question.id}
              question={question}
              index={index}
              answer={answers[question.id]}
              disabled={false}
              onChange={(answer) =>
                updateAnswer(question.id, answer)
              }
            />
          ))}

          <button
            type="submit"
            disabled={!allAnswered}
            className="min-h-11 rounded-control border border-ff-accent bg-ff-accent px-5 py-2.5 font-semibold text-ff-accent-foreground enabled:hover:shadow-[inset_0_0_0_2px_currentColor] disabled:cursor-not-allowed disabled:opacity-55"

          >
            Submit answers
          </button>
        </form>
      )}
    </section>
  );
}

