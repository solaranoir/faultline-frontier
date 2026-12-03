import { QuizSchema } from "../../schemas/quiz";

export const serviceBoundariesQuiz = QuizSchema.parse({
  id: "quiz-service-boundaries-01",
  title: "Service Boundaries Knowledge Check",
  description:
    "Seven questions on optimistic concurrency, tracing, contract tests, dataclasses, partial, and exception chaining.",
  passingScore: 80,
  questions: [
    {
      id: "occ-zero-rows",
      type: "single-choice",
      prompt:
        "`UPDATE accounts SET balance = 500, version = version + 1 WHERE id = 42 AND version = 3` updates zero rows. What does that mean?",
      options: [
        { id: "a", text: "The database failed and the update should be retried as is" },
        { id: "b", text: "Account 42 is no longer at version 3, or it does not exist" },
        { id: "c", text: "The update succeeded but the row count is not reported" },
      ],
      correctAnswer: "b",
      explanation:
        "Someone changed it first (409 Conflict) or it is missing (404). Retrying with the same stale version can never succeed.",
    },
    {
      id: "occ-when",
      type: "single-choice",
      prompt: "When is optimistic concurrency control the best fit?",
      options: [
        { id: "a", text: "When conflicting writes are relatively uncommon" },
        { id: "b", text: "When every request updates the same hot counter" },
        { id: "c", text: "When the database has no transactions" },
      ],
      correctAnswer: "a",
      explanation:
        "With rare conflicts nobody waits for locks. Under high contention, retries pile up and locking or atomic updates work better.",
    },
    {
      id: "trace-propagation",
      type: "single-choice",
      prompt: "A request passes from service A to service B. What should B's span have?",
      options: [
        { id: "a", text: "A new trace ID and a new span ID" },
        { id: "b", text: "The same trace ID and its own span ID" },
        { id: "c", text: "The same trace ID and the same span ID" },
      ],
      correctAnswer: "b",
      explanation:
        "One trace per request; each operation within it gets its own span, linked to its parent.",
    },
    {
      id: "contract",
      type: "true-false",
      prompt:
        "Contract tests need a complete end-to-end environment with every service running.",
      correctAnswer: false,
      explanation:
        "They check the agreed interface (for example a provider response against your Pydantic model) without the full environment.",
    },
    {
      id: "dataclass-validation",
      type: "single-choice",
      prompt:
        "`RadioObservation(frequency_mhz=\"fast\", signal_db=None, receiver=42)` is created from a frozen, slotted dataclass. What happens?",
      options: [
        { id: "a", text: "TypeError, because the field types do not match" },
        { id: "b", text: "FrozenInstanceError" },
        { id: "c", text: "It is created; dataclasses do not validate types at runtime" },
      ],
      correctAnswer: "c",
      explanation:
        "Annotations are not enforced. Use Pydantic to validate external payloads.",
    },
    {
      id: "partial",
      type: "single-choice",
      prompt:
        "`urban = partial(signal_loss, environment_factor=1.5)`. What does `urban(14.2, 100)` call?",
      options: [
        { id: "a", text: "signal_loss(14.2, 100, environment_factor=1.5)" },
        { id: "b", text: "signal_loss(1.5, 14.2, 100)" },
        { id: "c", text: "It raises, because partial needs every argument" },
      ],
      correctAnswer: "a",
      explanation:
        "partial stores the pre-filled keyword and appends the call's arguments.",
    },
    {
      id: "chaining",
      type: "multiple-choice",
      prompt:
        "`raise DataProviderError(\"Unable to retrieve\") from exc` runs inside `except ConnectionError as exc`. Which statements are true?",
      options: [
        { id: "a", text: "Callers see a DataProviderError" },
        { id: "b", text: "The ConnectionError is available as __cause__" },
        { id: "c", text: "The ConnectionError is discarded" },
        { id: "d", text: "pytest.raises(ConnectionError) would catch it" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Chaining gives callers a meaningful error and keeps the technical cause for debugging.",
    },
  ],
});
