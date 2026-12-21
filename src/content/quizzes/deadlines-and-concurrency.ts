import { QuizSchema } from "../../schemas/quiz";

/**
 * Rewritten in issue 325 for the Last Dispatch lab (same id). The other six
 * original questions moved to the four lessons it was split into.
 */
export const deadlinesAndConcurrencyQuiz = QuizSchema.parse({
  id: "quiz-deadlines-and-concurrency-01",
  title: "Last Dispatch Knowledge Check",
  description: "Six questions on combining deadlines, limits, timeouts, context and partial results in one client.",
  passingScore: 80,
  questions: [
    {
      id: "deadline-when",
      type: "single-choice",
      prompt: "When should fetch_all compute the cutoff for its shared deadline?",
      options: [
        { id: "a", text: "Inside each call, after it acquires a permit" },
        { id: "b", text: "Once, before any task starts, so queueing time counts against it" },
        { id: "c", text: "After the first service answers" },
      ],
      correctAnswer: "b",
      explanation: "Computed per call, each call would get a fresh budget and the queue wouldn't count. The caller's wait starts when the request does.",
    },
    {
      id: "smaller-limit",
      type: "single-choice",
      prompt: "Telegraph's own timeout is 300 ms and 820 ms of the deadline remain when it starts. How long may it run?",
      options: [
        { id: "a", text: "300 ms: the smaller of its timeout and the time left" },
        { id: "b", text: "820 ms: the deadline always wins" },
        { id: "c", text: "1,120 ms: the two add up" },
      ],
      correctAnswer: "a",
      explanation: "Each call gets min(its own timeout, the remaining budget).",
    },
    {
      id: "outcomes",
      type: "multiple-choice",
      prompt: "Which outcomes should fetch_all report in its result instead of raising?",
      options: [
        { id: "a", text: "A service that ran out of time" },
        { id: "b", text: "A service that raised ConnectionError" },
        { id: "c", text: "A service whose payload made our parser raise ValueError" },
        { id: "d", text: "The caller cancelling fetch_all" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Timeouts and dependency failures are expected and reported. A bug is raised (cancelling the rest), and cancellation always propagates.",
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
      id: "bulkhead",
      type: "single-choice",
      prompt: "Telegraph slows to a crawl and its calls hold both shared permits for most of the deadline. Which change stops one slow dependency from starving the others?",
      options: [
        { id: "a", text: "A rate limiter on Telegraph" },
        { id: "b", text: "A shorter per-dependency timeout for Telegraph, or a separate limit (a bulkhead) for it" },
        { id: "c", text: "A longer shared deadline" },
      ],
      correctAnswer: "b",
      explanation:
        "Its own timeout returns its permit sooner, and a bulkhead keeps its calls from taking permits others need. A rate limiter caps frequency, not how long calls hold permits.",
    },
    {
      id: "test-queueing",
      type: "single-choice",
      prompt: "Which test proves that queueing counts against the deadline?",
      options: [
        { id: "a", text: "Five fast services with a limit of 5 all succeed" },
        { id: "b", text: "With a limit of 1, a hanging first service and a 100 ms deadline, the queued services time out without being called" },
        { id: "c", text: "One service with a 2-second sleep times out" },
      ],
      correctAnswer: "b",
      explanation: "Only a full queue and a short deadline show that waiting for a permit spends the budget, and the call counts show nothing started late.",
    },
  ],
});
