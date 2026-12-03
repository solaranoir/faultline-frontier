import { QuizSchema } from "../../schemas/quiz";

export const backpressureAndFailuresQuiz = QuizSchema.parse({
  id: "quiz-backpressure-and-failures-01",
  title: "Backpressure and Concurrent Failures Knowledge Check",
  description:
    "Seven questions on circuit breakers, backpressure, cancellation, exception groups, and async producers and consumers.",
  passingScore: 80,
  questions: [
    {
      id: "half-open",
      type: "single-choice",
      prompt: "What happens in a circuit breaker's half-open state?",
      options: [
        { id: "a", text: "All requests pass while failures are counted" },
        { id: "b", text: "A limited number of trial requests decide whether to close or reopen" },
        { id: "c", text: "All requests are rejected until an operator resets it" },
      ],
      correctAnswer: "b",
      explanation:
        "Half-open allows a few probes after the cool-down. Success closes the circuit; failure reopens it.",
    },
    {
      id: "fake-clock",
      type: "single-choice",
      prompt: "How should a test check that a breaker recovers after its 30-second cool-down?",
      options: [
        { id: "a", text: "time.sleep(30) and then call it" },
        { id: "b", text: "Inject a clock and advance it by 30 seconds" },
        { id: "c", text: "Set reset_after=0 in the test" },
      ],
      correctAnswer: "b",
      explanation:
        "An injected clock tests the real 30-second boundary instantly and deterministically. Setting it to 0 would skip the behavior you need to verify.",
    },
    {
      id: "unbounded-queue",
      type: "true-false",
      prompt:
        "Putting an unbounded queue between a fast producer and a slow consumer solves the overload.",
      correctAnswer: false,
      explanation:
        "It postpones the consequences while consuming memory and making queued work stale.",
    },
    {
      id: "cancellation-rollback",
      type: "single-choice",
      prompt:
        "A client cancels its request after the server's database transaction has committed. What happens to the write?",
      options: [
        { id: "a", text: "It is rolled back automatically" },
        { id: "b", text: "It stands; cancelling the caller cannot undo committed work" },
        { id: "c", text: "It is retried by the database" },
      ],
      correctAnswer: "b",
      explanation:
        "Cancellation is not rollback. Committed effects remain, so retries must be idempotent.",
    },
    {
      id: "except-star",
      type: "multiple-choice",
      prompt:
        "An ExceptionGroup contains a ConnectionError and a TimeoutError. The code has `except* ConnectionError` and `except* TimeoutError` clauses. Which statements are true?",
      options: [
        { id: "a", text: "Both clauses run, each with its matching subgroup" },
        { id: "b", text: "Only the first matching clause runs" },
        { id: "c", text: "An exception type with no matching clause is re-raised" },
        { id: "d", text: "except* retries the failed tasks" },
      ],
      correctAnswers: ["a", "c"],
      explanation:
        "except* splits the group by type, so several clauses can run. Anything left unmatched propagates; nothing is retried automatically.",
    },
    {
      id: "task-done",
      type: "single-choice",
      prompt: "What does asyncio.Queue.task_done() tell you?",
      options: [
        { id: "a", text: "The item was processed successfully" },
        { id: "b", text: "The consumer finished with the item, successfully or not" },
        { id: "c", text: "The item was written to durable storage" },
      ],
      correctAnswer: "b",
      explanation:
        "It is bookkeeping for join(). Record success and failure separately.",
    },
    {
      id: "mechanisms",
      type: "single-choice",
      prompt: "Which mechanism controls how many operations run at the same time?",
      options: [
        { id: "a", text: "Rate limiter (token bucket)" },
        { id: "b", text: "Concurrency limiter (semaphore)" },
        { id: "c", text: "Circuit breaker (state machine)" },
      ],
      correctAnswer: "b",
      explanation:
        "Rate limiting controls frequency, backpressure controls producers, and a breaker gates unhealthy dependencies. A semaphore caps simultaneous work.",
    },
  ],
});
