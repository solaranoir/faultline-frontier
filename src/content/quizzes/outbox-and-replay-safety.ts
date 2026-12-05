import { QuizSchema } from "../../schemas/quiz";

export const outboxAndReplaySafetyQuiz = QuizSchema.parse({
  id: "quiz-outbox-and-replay-safety-01",
  title: "Outbox and Replay Safety Knowledge Check",
  description:
    "Seven questions on isolation anomalies, the transactional outbox, replay-safe consumers, singledispatch, descriptors, and fixtures.",
  passingScore: 80,
  questions: [
    {
      id: "anomaly",
      type: "single-choice",
      prompt:
        "A report runs SELECT count(*) FROM orders WHERE status = 'open' twice in one transaction and gets 12, then 13, because another transaction inserted an open order. Which anomaly is this?",
      options: [
        { id: "a", text: "Dirty read" },
        { id: "b", text: "Non-repeatable read" },
        { id: "c", text: "Phantom read" },
      ],
      correctAnswer: "c",
      explanation:
        "The set of matching rows changed. A non-repeatable read is the same row returning a different value; a dirty read sees uncommitted data.",
    },
    {
      id: "invariant",
      type: "single-choice",
      prompt:
        "Two $80 withdrawals run concurrently against a $100 balance and both transactions commit. What should the test assert?",
      options: [
        { id: "a", text: "That both transactions committed without errors" },
        { id: "b", text: "That the total paid out never exceeds the starting balance" },
        { id: "c", text: "That the final balance is not negative" },
      ],
      correctAnswer: "b",
      explanation:
        "Test the business invariant. A lost update can leave a plausible, non-negative balance (20) after paying out $160.",
    },
    {
      id: "outbox-what",
      type: "single-choice",
      prompt: "What problem does the transactional outbox solve?",
      options: [
        { id: "a", text: "A database change committing while its event is never published" },
        { id: "b", text: "Consumers receiving the same event twice" },
        { id: "c", text: "Events arriving at consumers out of order" },
      ],
      correctAnswer: "a",
      explanation:
        "The event row commits with the business change, so it cannot be lost. Duplicates still happen, which is the consumer's job.",
    },
    {
      id: "delivery",
      type: "true-false",
      prompt:
        "If the publisher marks each event published only after the broker accepts it, the outbox gives exactly-once delivery.",
      correctAnswer: false,
      explanation:
        "A crash between send and mark resends the event. The outbox gives at-least-once delivery.",
    },
    {
      id: "replay",
      type: "multiple-choice",
      prompt: "Which make a consumer replay-safe?",
      options: [
        { id: "a", text: "Insert the event_id into a unique-keyed table in the same transaction as the effect" },
        { id: "b", text: "A business-level unique constraint, such as one receipt per invoice" },
        { id: "c", text: "Checking the processed table in one transaction and applying the effect in another" },
        { id: "d", text: "Asking the broker to deliver each message only once" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Marker and effect must commit together. A check in a separate transaction reopens the race, and brokers cannot promise exactly-once effects.",
    },
    {
      id: "dispatch",
      type: "single-choice",
      prompt:
        "A singledispatch function has implementations registered for str and float. What does normalize(14) do?",
      options: [
        { id: "a", text: "Uses the float implementation, because 14 is numeric" },
        { id: "b", text: "Falls through to the base function, because int is not a subclass of float" },
        { id: "c", text: "Raises at registration time" },
      ],
      correctAnswer: "b",
      explanation:
        "Dispatch follows the class hierarchy of the first argument's runtime type. Register int explicitly if you need it.",
    },
    {
      id: "fixture-scope",
      type: "single-choice",
      prompt:
        "A session-scoped fixture yields a list that tests append to. test_empty passes alone but fails in the full suite. Why?",
      options: [
        { id: "a", text: "Teardown after yield runs before each test" },
        { id: "b", text: "All tests share one list, so earlier tests leave data behind" },
        { id: "c", text: "Session fixtures cannot yield" },
      ],
      correctAnswer: "b",
      explanation:
        "A session fixture is created once. Use function scope for mutable state, or reset it in a function-scoped fixture.",
    },
  ],
});
