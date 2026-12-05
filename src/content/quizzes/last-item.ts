import { QuizSchema } from "../../schemas/quiz";

export const lastItemQuiz = QuizSchema.parse({
  id: "quiz-last-item-01",
  title: "Invariants Knowledge Check",
  description:
    "Seven questions on lost updates, ABA, write skew, uniqueness, overselling, compensation, and asyncio.",
  passingScore: 80,
  questions: [
    {
      id: "barrier",
      type: "single-choice",
      prompt: "Why use a barrier in a lost-update test?",
      options: [
        { id: "a", text: "To make the test run faster" },
        { id: "b", text: "To force both workers to read before either writes, on every run" },
        { id: "c", text: "To stop the workers from running at the same time" },
      ],
      correctAnswer: "b",
      explanation: "A test that depends on timing luck can pass for months and then fail in production.",
    },
    {
      id: "aba",
      type: "single-choice",
      prompt:
        "A job went PENDING → PROCESSING → PENDING while worker 1 was paused. Which claim rejects worker 1's stale attempt?",
      options: [
        { id: "a", text: "WHERE status = 'pending'" },
        { id: "b", text: "WHERE status = 'pending' AND version = :version_read" },
        { id: "c", text: "An asyncio.Lock around the claim" },
      ],
      correctAnswer: "b",
      explanation: "The status matches again, but the version has moved on.",
    },
    {
      id: "skew",
      type: "true-false",
      prompt:
        "Per-record version checks prevent two transactions from together breaking a rule that spans two rows.",
      correctAnswer: false,
      explanation:
        "That is write skew: the transactions write different rows, so no version conflict fires.",
    },
    {
      id: "skew-fixes",
      type: "multiple-choice",
      prompt: "Which of these can prevent write skew?",
      options: [
        { id: "a", text: "SERIALIZABLE isolation, retrying on serialization failures" },
        { id: "b", text: "SELECT ... FOR UPDATE on every row the decision reads" },
        { id: "c", text: "Writing a shared row so the conflict becomes a write-write conflict" },
        { id: "d", text: "Checking the rule again in Python after committing" },
      ],
      correctAnswers: ["a", "b", "c"],
      explanation: "A check after commit only finds the damage; it does not prevent it.",
    },
    {
      id: "duplicate",
      type: "single-choice",
      prompt:
        "INSERT ... ON CONFLICT (event_id) DO NOTHING inserted nothing. The stored payload differs from the new one. What should happen?",
      options: [
        { id: "a", text: "Report success: the event already exists" },
        { id: "b", text: "Overwrite the stored payload" },
        { id: "c", text: "Report a conflict: the same ID with different data is a client bug" },
      ],
      correctAnswer: "c",
      explanation: "Only an identical payload is a harmless retry.",
    },
    {
      id: "lock",
      type: "single-choice",
      prompt:
        "Your FastAPI app runs four Uvicorn workers. reserve() holds an asyncio.Lock. Can it oversell?",
      options: [
        { id: "a", text: "No, the lock serializes every reservation" },
        { id: "b", text: "Yes, each worker process has its own lock" },
        { id: "c", text: "Only if the lock is not fair" },
      ],
      correctAnswer: "b",
      explanation: "Shared stock needs atomicity in the shared database, such as a conditional UPDATE.",
    },
    {
      id: "gather",
      type: "multiple-choice",
      prompt: "One awaitable in asyncio.gather() raises. With the default arguments...",
      options: [
        { id: "a", text: "The exception is re-raised to the caller" },
        { id: "b", text: "The other awaitables keep running and their side effects still happen" },
        { id: "c", text: "The other awaitables are cancelled" },
        { id: "d", text: "Every result and exception is returned in a list" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Collecting every outcome needs return_exceptions=True; cancelling the rest needs a TaskGroup.",
    },
  ],
});
