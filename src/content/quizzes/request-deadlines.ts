import { QuizSchema } from "../../schemas/quiz";

/** Issue 325: three questions kept from Out of Time, three added. */
export const requestDeadlinesQuiz = QuizSchema.parse({
  id: "quiz-request-deadlines",
  title: "Racing the Deadline Knowledge Check",
  description: "Six questions on deadlines, remaining budgets, cancellation and propagation.",
  passingScore: 75,
  questions: [
    {
      id: "timeouts-add-up",
      type: "single-choice",
      prompt:
        "An endpoint has a 2-second deadline and calls three services in sequence, each with a 1-second timeout. What is the worst case?",
      options: [
        { id: "a", text: "2 seconds, because the deadline wins automatically" },
        { id: "b", text: "About 3 seconds, unless each call only gets the remaining budget" },
        { id: "c", text: "1 second, because timeouts run in parallel" },
      ],
      correctAnswer: "b",
      explanation:
        "Per-call timeouts add up. Only a shared deadline, with each call given the time remaining, bounds the whole request.",
    },
    {
      id: "monotonic-clock",
      type: "single-choice",
      prompt: "Which clock should measure a request's remaining budget?",
      options: [
        { id: "a", text: "time.time(), because it matches the timestamps in the logs" },
        { id: "b", text: "A monotonic clock such as time.monotonic() or loop.time()" },
        { id: "c", text: "Either: the difference between two readings is always correct" },
      ],
      correctAnswer: "b",
      explanation:
        "The wall clock can jump when the machine synchronises its time, so differences measured with it can be wrong. A monotonic clock only moves forward.",
    },
    {
      id: "no-retry-after-deadline",
      type: "true-false",
      prompt:
        "Once a request's deadline has expired, a retry loop may still start one more attempt if the error was transient.",
      correctAnswer: false,
      explanation:
        "Nobody is waiting for the result any more. Retries after the deadline waste capacity and add load to a dependency that may already be struggling.",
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
      id: "thread-keeps-running",
      type: "single-choice",
      prompt:
        "A coroutine awaits asyncio.to_thread(build_report) inside asyncio.timeout(0.1). The report takes 2 seconds. What happens at 0.1 s?",
      options: [
        { id: "a", text: "The thread is killed and build_report stops immediately" },
        { id: "b", text: "The caller gets TimeoutError, but build_report keeps running in its thread until it finishes" },
        { id: "c", text: "Nothing: timeouts don't apply to threads" },
      ],
      correctAnswer: "b",
      explanation:
        "The waiting coroutine is cancelled, so the caller stops waiting. Python can't stop a running thread, so the work finishes, and anything it writes is written late.",
    },
    {
      id: "deadline-header",
      type: "multiple-choice",
      prompt: "The gateway sends a downstream service the header X-Request-Budget-Ms: 150. Which statements are true?",
      options: [
        { id: "a", text: "The downstream service must read it and enforce it with its own timeout" },
        { id: "b", text: "Sending a duration avoids depending on the two machines' clocks agreeing" },
        { id: "c", text: "The header guarantees the downstream work stops after 150 ms" },
        { id: "d", text: "The header replaces the gateway's own deadline" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Deadline metadata is advisory: it bounds work only where the receiver enforces it. A duration travels safely between machines, and the gateway still enforces its own deadline.",
    },
  ],
});
