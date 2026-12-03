import { QuizSchema } from "../../schemas/quiz";

export const deadlinesAndConcurrencyQuiz = QuizSchema.parse({
  id: "quiz-deadlines-and-concurrency-01",
  title: "Deadlines and Concurrency Knowledge Check",
  description:
    "Seven questions on deadlines, consistency, fault injection, and asyncio concurrency controls.",
  passingScore: 80,
  questions: [
    {
      id: "timeouts-add-up",
      type: "single-choice",
      prompt:
        "An endpoint has a 2-second deadline and calls three services in sequence, each with a 1-second timeout. What is the worst case?",
      options: [
        { id: "a", text: "2 seconds, because the deadline wins automatically" },
        { id: "b", text: "About 3 seconds, unless the remaining budget is propagated" },
        { id: "c", text: "1 second, because timeouts run in parallel" },
      ],
      correctAnswer: "b",
      explanation:
        "Per-call timeouts add up. Only a shared deadline, passed to each call as the remaining budget, bounds the whole request.",
    },
    {
      id: "no-retry-after-deadline",
      type: "true-false",
      prompt:
        "Once a request's deadline has expired, a retry loop may still start one more attempt if the error was transient.",
      correctAnswer: false,
      explanation:
        "Nobody is waiting for the result any more. Retries after the deadline waste capacity, and can add load to a dependency that is already struggling.",
    },
    {
      id: "bounded-polling",
      type: "single-choice",
      prompt:
        "How should a test check a value written to an eventually consistent system?",
      options: [
        { id: "a", text: "sleep(5) and then read once" },
        { id: "b", text: "Poll the normal read path until it matches, with a bounded timeout" },
        { id: "c", text: "Read directly from the primary database in the test" },
      ],
      correctAnswer: "b",
      explanation:
        "Bounded polling is fast when things work and fails clearly when they don't. Reading from the primary in the test would bypass the path users actually take.",
    },
    {
      id: "cancelled-error",
      type: "single-choice",
      prompt: "Why might asyncio.timeout(2) fail to stop a coroutine?",
      options: [
        { id: "a", text: "The coroutine catches CancelledError and does not re-raise it" },
        { id: "b", text: "asyncio.timeout only works with asyncio.sleep" },
        { id: "c", text: "The timeout uses the wall clock, which can jump" },
      ],
      correctAnswer: "a",
      explanation:
        "The timeout works by cancelling the task. Cancellation is cooperative, so code that swallows CancelledError defeats it.",
    },
    {
      id: "semaphore-not-rate-limiter",
      type: "single-choice",
      prompt:
        "A dependency allows 50 requests per second. Is asyncio.Semaphore(5) enough to stay within that limit?",
      options: [
        { id: "a", text: "Yes, five slots means at most five requests per second" },
        { id: "b", text: "No, it limits concurrent requests, not their rate" },
        { id: "c", text: "Yes, if every request has a timeout" },
      ],
      correctAnswer: "b",
      explanation:
        "With 10 ms calls, five slots allow about 500 requests per second. Use a rate limiter such as a token bucket for request frequency.",
    },
    {
      id: "contextvars-boundaries",
      type: "multiple-choice",
      prompt: "Which statements about contextvars are true?",
      options: [
        { id: "a", text: "New asyncio tasks start with a copy of their creator's context" },
        { id: "b", text: "Values set in one task do not leak into concurrent sibling tasks" },
        { id: "c", text: "Values automatically travel with an HTTP request to another service" },
        { id: "d", text: "Values are shared between worker processes" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Context is per task and copied at task creation. It does not cross process or network boundaries; send IDs in headers and set them again on arrival.",
    },
    {
      id: "fault-injection-first",
      type: "single-choice",
      prompt:
        "Your service depends on Redis. What should you do before running chaos experiments in staging?",
      options: [
        { id: "a", text: "Nothing; chaos experiments are the first step" },
        { id: "b", text: "Write deterministic fault-injection tests that assert degradation and recovery" },
        { id: "c", text: "Remove Redis so it cannot fail" },
      ],
      correctAnswer: "b",
      explanation:
        "Deterministic fault injection gives repeatable, precise assertions. Chaos engineering builds on that foundation.",
    },
  ],
});
