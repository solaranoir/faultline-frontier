import { QuizSchema } from "../../schemas/quiz";

/** The Dispatch Manifest: TypedDict and Boundary Validation (issue 337). */
export const dispatchManifestQuiz = QuizSchema.parse({
  id: "quiz-dispatch-manifest",
  title: "The Dispatch Manifest Knowledge Check",
  description:
    "Five questions on absent and null fields, total=False, safe access and runtime validation.",
  passingScore: 80,
  questions: [
    {
      id: "absent-null",
      type: "single-choice",
      prompt:
        "signal_db: NotRequired[float] and operator_note: str | None. Which statement is right?",
      options: [
        { id: "a", text: "Both keys may be missing" },
        { id: "b", text: "signal_db may be missing; operator_note is always present but may be None" },
        { id: "c", text: "Both keys are always present" },
      ],
      correctAnswer: "b",
      explanation:
        "NotRequired is about the key's presence. | None is about the value, and says nothing about presence.",
    },
    {
      id: "total-false",
      type: "single-choice",
      prompt:
        "class Draft(TypedDict, total=False) with callsign: Required[str]. Which dict is valid?",
      options: [
        { id: "a", text: "{}" },
        { id: "b", text: "{'callsign': 'KK7QEA'}" },
        { id: "c", text: "{'frequency_khz': 7074.0}" },
      ],
      correctAnswer: "b",
      explanation:
        "total=False makes keys optional, and Required marks callsign as the exception.",
    },
    {
      id: "mypy-index",
      type: "true-false",
      prompt:
        "mypy --strict reports obs['signal_db'] when signal_db is NotRequired.",
      correctAnswer: false,
      explanation:
        "mypy accepts it, and it raises KeyError when the key is absent. Pyright reports it by default. Use .get() or an in check.",
    },
    {
      id: "typing",
      type: "single-choice",
      prompt:
        "Which statement about TypedDict is true?",
      options: [
        { id: "a", text: "A TypedDict rejects a missing key at runtime" },
        { id: "b", text: "A TypedDict value is a plain dict at runtime" },
        { id: "c", text: "TypedDict is enough to validate untrusted JSON" },
      ],
      correctAnswer: "b",
      explanation:
        "TypedDict is static typing only. Validate untrusted payloads at runtime: with explicit checks, or with a Pydantic model as in Terms of the Treaty.",
    },
    {
      id: "boundary",
      type: "single-choice",
      prompt:
        "A validated observation arrives without signal_db. What should the validator return?",
      options: [
        { id: "a", text: "The observation with signal_db set to None" },
        { id: "b", text: "The observation with signal_db set to 0.0" },
        { id: "c", text: "The observation with signal_db left absent" },
      ],
      correctAnswer: "c",
      explanation:
        "Inventing a value turns 'not measured' into a measurement. Keep the absence, and let readers use .get() with a default that fits their use.",
    },
  ],
});
