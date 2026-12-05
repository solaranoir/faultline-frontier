
import type { Question } from "../../schemas/quiz";
import type { Answer } from "./quiz-utils";

type Props = {
  question: Question;
  index: number;
  answer: Answer | undefined;
  disabled: boolean;
  onChange: (answer: Answer) => void;
};

export function QuizQuestion({
  question,
  index,
  answer,
  disabled,
  onChange,
}: Props) {
  return (
    <fieldset
      disabled={disabled}
      // min-w-0: fieldsets default to min-width: min-content, which lets long
      // unbreakable text (code in prompts and options) overflow narrow screens.
      className="min-w-0 space-y-4 rounded-panel border border-ff-border bg-ff-elevated p-5"
    >
      <legend className="px-2 font-semibold [overflow-wrap:anywhere]">
        {index + 1}. {question.prompt}
      </legend>

      <p className="font-mono text-meta text-ff-muted">
        {question.points} points
      </p>

      {question.type === "true-false" ? (
        <div className="space-y-2">
          {[true, false].map((value) => (
            <label
              key={String(value)}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-ff-border p-3 has-[:checked]:border-ff-accent has-[:checked]:bg-ff-selected"
            >
              <input
                type="radio"
                name={question.id}
                checked={answer === value}
                onChange={() => onChange(value)}
              />
              {value ? "True" : "False"}
            </label>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {question.options.map((option) => {
            const isMultiple =
              question.type === "multiple-choice";

            const selected = isMultiple
              ? Array.isArray(answer) &&
                answer.includes(option.id)
              : answer === option.id;

            return (
              <label
                key={option.id}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-ff-border p-3 has-[:checked]:border-ff-accent has-[:checked]:bg-ff-selected"
              >
                <input
                  type={isMultiple ? "checkbox" : "radio"}
                  name={question.id}
                  checked={selected}
                  onChange={() => {
                    if (!isMultiple) {
                      onChange(option.id);
                      return;
                    }

                    const current = Array.isArray(answer)
                      ? answer
                      : [];

                    onChange(
                      selected
                        ? current.filter(
                            (id) => id !== option.id
                          )
                        : [...current, option.id]
                    );
                  }}
                />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {option.text}
                </span>
              </label>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

