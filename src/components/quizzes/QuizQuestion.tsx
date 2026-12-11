
import type { Question } from "../../schemas/quiz";
import type { Answer } from "./quiz-utils";

/**
 * One answer option. Selected: the native radio or checkbox shows the
 * choice by shape, and the row adds the selected surface and accent edge.
 * Disabled (a locked fieldset): dimmed with a not-allowed cursor.
 */
const OPTION =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-ff-border p-3 hover:border-ff-accent has-[:checked]:border-ff-accent has-[:checked]:bg-ff-selected has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-55 [&>input]:size-5 [&>input]:shrink-0 [&>input]:accent-ff-accent";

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
      {/* Floated so a long, wrapping prompt sits inside the box instead of breaking its top edge (#98). */}
      <legend className="float-left w-full font-semibold [overflow-wrap:anywhere]">
        {index + 1}. {question.prompt}
      </legend>

      <p className="clear-left pt-1 font-mono text-meta text-ff-muted">
        {question.points} points
      </p>

      {question.type === "true-false" ? (
        <div className="space-y-2">
          {[true, false].map((value) => (
            <label
              key={String(value)}
              className={OPTION}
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
                className={OPTION}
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

