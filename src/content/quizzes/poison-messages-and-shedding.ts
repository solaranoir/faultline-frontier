import { QuizSchema } from "../../schemas/quiz";

export const poisonMessagesAndSheddingQuiz = QuizSchema.parse({
  id: "quiz-poison-messages-and-shedding-01",
  title: "Poison Messages and Load Shedding Knowledge Check",
  description:
    "Seven questions on rebalancing, poison messages, load shedding, ExceptionGroup, batched, and monkeypatch.",
  passingScore: 80,
  questions: [
    {
      id: "offset-order",
      type: "single-choice",
      prompt:
        "A consumer writes a record and then commits its offset. It crashes between the two. What happens after the rebalance?",
      options: [
        { id: "a", text: "The message is lost" },
        { id: "b", text: "The message is processed again, so the write must be idempotent" },
        { id: "c", text: "The broker rolls back the write" },
      ],
      correctAnswer: "b",
      explanation:
        "The replacement resumes from the last committed offset. Committing first would risk losing the message instead.",
    },
    {
      id: "poison",
      type: "single-choice",
      prompt: "A message fails Pydantic validation. What should the consumer do?",
      options: [
        { id: "a", text: "Retry it with exponential backoff" },
        { id: "b", text: "Quarantine it with its payload and errors, then acknowledge it" },
        { id: "c", text: "Acknowledge it and drop it" },
      ],
      correctAnswer: "b",
      explanation: "Validation failures are permanent. Keep the evidence, then let the partition move on.",
    },
    {
      id: "ack-order",
      type: "true-false",
      prompt: "It is safe to acknowledge a poison message before writing it to the quarantine table.",
      correctAnswer: false,
      explanation: "A crash in between would lose it. Write to quarantine first, then acknowledge.",
    },
    {
      id: "shed-vs-semaphore",
      type: "single-choice",
      prompt: "Which of these is load shedding?",
      options: [
        { id: "a", text: "Requests wait on a Semaphore(100) until a slot frees up" },
        { id: "b", text: "Requests beyond 100 in flight get an immediate 503" },
        { id: "c", text: "Requests are queued in an unbounded list" },
      ],
      correctAnswer: "b",
      explanation: "Shedding rejects excess work at admission. Waiting just queues it.",
    },
    {
      id: "groups",
      type: "multiple-choice",
      prompt: "A batch raises an ExceptionGroup containing ValueError, ConnectionError, and KeyError. The caller has except* ValueError and except* ConnectionError. Which are true?",
      options: [
        { id: "a", text: "Both handlers run" },
        { id: "b", text: "The KeyError is re-raised in an ExceptionGroup" },
        { id: "c", text: "The KeyError is silently dropped" },
        { id: "d", text: "Each exception automatically records which input record caused it" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Unhandled types stay visible. Attach record context yourself, for example with add_note().",
    },
    {
      id: "batched",
      type: "single-choice",
      prompt: "What does list(batched(range(7), 3)) return in Python 3.12?",
      options: [
        { id: "a", text: "[(0, 1, 2), (3, 4, 5)]" },
        { id: "b", text: "[(0, 1, 2), (3, 4, 5), (6,)]" },
        { id: "c", text: "It raises ValueError" },
      ],
      correctAnswer: "b",
      explanation: "The final batch may be short. strict=True (3.13+) would raise instead.",
    },
    {
      id: "monkeypatch",
      type: "single-choice",
      prompt: "What does monkeypatch do after a test that called monkeypatch.setenv(\"RETRY_LIMIT\", \"5\")?",
      options: [
        { id: "a", text: "Leaves RETRY_LIMIT set for the rest of the session" },
        { id: "b", text: "Restores the previous value, or removes the variable" },
        { id: "c", text: "Restores it only if the test passed" },
      ],
      correctAnswer: "b",
      explanation: "Every monkeypatch change is undone at teardown, pass or fail.",
    },
  ],
});
