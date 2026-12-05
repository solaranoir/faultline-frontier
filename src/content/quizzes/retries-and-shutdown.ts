import { QuizSchema } from "../../schemas/quiz";

export const retriesAndShutdownQuiz = QuizSchema.parse({
  id: "quiz-retries-and-shutdown-01",
  title: "Retries and Shutdown Knowledge Check",
  description:
    "Seven questions on idempotency-key expiry, jitter, graceful shutdown, shield, deque, and stateful testing.",
  passingScore: 80,
  questions: [
    {
      id: "expiry",
      type: "single-choice",
      prompt:
        "Idempotency keys expire after 24 hours. A successful payment is retried after 25 hours. What prevents a second charge?",
      options: [
        { id: "a", text: "Nothing; the key has expired" },
        { id: "b", text: "A durable unique constraint on the business ID, such as payment_id" },
        { id: "c", text: "The client's retry counter" },
      ],
      correctAnswer: "b",
      explanation: "The cache is a fast path. The business rule must live in a constraint that never expires.",
    },
    {
      id: "key-reuse",
      type: "single-choice",
      prompt: "A client reuses an active idempotency key with a different payload. What should the API do?",
      options: [
        { id: "a", text: "Return the stored result of the first request" },
        { id: "b", text: "Process the new payload" },
        { id: "c", text: "Reject the request as a client error" },
      ],
      correctAnswer: "c",
      explanation: "The same key must mean the same operation. A mismatch is a bug that should be surfaced.",
    },
    {
      id: "jitter",
      type: "single-choice",
      prompt: "What does full jitter add to exponential backoff?",
      options: [
        { id: "a", text: "A random delay between 0 and the exponential cap" },
        { id: "b", text: "A fixed extra second per attempt" },
        { id: "c", text: "More attempts" },
      ],
      correctAnswer: "a",
      explanation: "Randomizing the delay breaks the synchronization between clients that failed together.",
    },
    {
      id: "shutdown",
      type: "multiple-choice",
      prompt: "Which belong in a graceful shutdown on SIGTERM?",
      options: [
        { id: "a", text: "Stop accepting new messages" },
        { id: "b", text: "Finish in-flight work within a deadline" },
        { id: "c", text: "Acknowledge every received message so nothing is redelivered" },
        { id: "d", text: "Acknowledge only messages whose effects are durable" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation:
        "Acknowledging unfinished work loses it. Unacknowledged messages are replayed, so processing must be idempotent.",
    },
    {
      id: "shield",
      type: "true-false",
      prompt: "Wrapping a database write in asyncio.shield() guarantees it completes even if the process crashes.",
      correctAnswer: false,
      explanation:
        "shield only protects against cancellation of the caller. It is not durability.",
    },
    {
      id: "deque",
      type: "single-choice",
      prompt: "Why prefer deque.popleft() over list.pop(0) for a FIFO buffer?",
      options: [
        { id: "a", text: "deque is thread-safe for every operation" },
        { id: "b", text: "popleft() is O(1); list.pop(0) shifts every remaining element" },
        { id: "c", text: "deque persists to disk" },
      ],
      correctAnswer: "b",
      explanation: "Draining 100,000 items takes about 0.8 s with a list and a few milliseconds with a deque.",
    },
    {
      id: "stateful",
      type: "single-choice",
      prompt: "What does a Hypothesis RuleBasedStateMachine generate?",
      options: [
        { id: "a", text: "Random inputs to a single function call" },
        { id: "b", text: "Sequences of operations, checking invariants after each step" },
        { id: "c", text: "Mutations of the source code" },
      ],
      correctAnswer: "b",
      explanation: "Rules are the operations, invariants are what must always hold, and failures shrink to a short sequence.",
    },
  ],
});
