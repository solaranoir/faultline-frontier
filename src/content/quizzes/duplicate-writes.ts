import { QuizSchema } from "../../schemas/quiz";

export const duplicateWritesQuiz = QuizSchema.parse({
  id: "quiz-duplicate-writes",
  title: "Phantom POST Knowledge Check",
  description: "Idempotency keys, ambiguous timeouts, and atomic deduplication.",
  passingScore: 75,
  questions: [
    {
      id: "check-then-insert",
      type: "single-choice",
      prompt: "Why is \"check whether the key exists, then insert\" unsafe?",
      options: [
        { id: "a", text: "Two requests may pass the check concurrently" },
        { id: "b", text: "It uses too much disk space" },
        { id: "c", text: "HTTP POST cannot be retried" },
      ],
      correctAnswer: "a",
      explanation:
        "Only an atomic uniqueness guarantee closes the concurrent check-then-insert race.",
      points: 10,
    },
    {
      id: "timeout-meaning",
      type: "true-false",
      prompt: "A client timeout proves the server did not commit the write.",
      correctAnswer: false,
      explanation:
        "The write may have committed and only the response was lost.",
      points: 10,
    },
    {
      id: "key-lifetime",
      type: "single-choice",
      prompt: "When should the client generate the idempotency key?",
      options: [
        { id: "a", text: "Fresh on every retry attempt" },
        { id: "b", text: "Once per logical operation, reused across retries" },
        { id: "c", text: "Only after the first attempt fails" },
      ],
      correctAnswer: "b",
      explanation:
        "A new key per attempt makes every retry look like a new operation.",
      points: 10,
    },
    {
      id: "duplicate-response",
      type: "multiple-choice",
      prompt: "Which behaviors are correct for a genuine duplicate request?",
      options: [
        { id: "a", text: "Return the stored outcome of the original request" },
        { id: "b", text: "Perform the business effect a second time" },
        { id: "c", text: "Keep the stored outcome in the same transaction as the effect" },
        { id: "d", text: "Return a random new ID" },
      ],
      correctAnswers: ["a", "c"],
      explanation:
        "Duplicates should see the original answer, and that answer must be stored atomically with the effect.",
      points: 10,
    },
  ],
});
