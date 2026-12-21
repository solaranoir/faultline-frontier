import { QuizSchema } from "../../schemas/quiz";

export const silentRelayQuiz = QuizSchema.parse({
  id: "quiz-silent-relay",
  title: "Relay Operator's Knowledge Check",
  description: "Retry eligibility, attempt counts, backoff, jitter and deterministic retry tests.",
  passingScore: 75,
  questions: [
    {
      id: "retry-eligible",
      type: "multiple-choice",
      prompt: "Which failures should a health-check retry loop retry?",
      options: [
        { id: "a", text: "ConnectionError: the connection was refused" },
        { id: "b", text: "TimeoutError: no answer in time" },
        { id: "c", text: "TypeError raised by a mistake in the calling code" },
        { id: "d", text: "asyncio.CancelledError" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Refused connections and timeouts are transient and may succeed on the next try. A TypeError is a bug that will fail the same way every time, and cancellation must always propagate, never be retried.",
      points: 10,
    },
    {
      id: "attempt-count",
      type: "single-choice",
      prompt: "With max_attempts=4 and every call failing with ConnectionError, how many calls and how many waits happen?",
      options: [
        { id: "a", text: "4 calls and 4 waits" },
        { id: "b", text: "4 calls and 3 waits" },
        { id: "c", text: "5 calls and 4 waits" },
      ],
      correctAnswer: "b",
      explanation:
        "max_attempts counts every call, including the first. Waits happen only between calls, and there is no wait after the final attempt because nothing follows it.",
      points: 10,
    },
    {
      id: "backoff-delays",
      type: "single-choice",
      prompt: "Base 0.5 s, cap 3 s, no jitter: what are the waits before retries 0, 1, 2 and 3?",
      options: [
        { id: "a", text: "0.5, 1, 2, 3" },
        { id: "b", text: "0.5, 1, 2, 4" },
        { id: "c", text: "0.5, 0.5, 0.5, 0.5" },
      ],
      correctAnswer: "a",
      explanation: "min(cap, base * 2**n) gives 0.5, 1, 2, then min(3, 4) = 3. The cap is what keeps a long outage from producing ever-longer waits.",
      points: 10,
    },
    {
      id: "why-jitter",
      type: "single-choice",
      prompt: "Five hundred watchdogs lose the relay at the same moment and all use the same capped exponential backoff without jitter. What goes wrong?",
      options: [
        { id: "a", text: "Nothing: backoff already spreads them out" },
        { id: "b", text: "They all retry at the same instants, so each retry arrives as a burst" },
        { id: "c", text: "They give up too early" },
      ],
      correctAnswer: "b",
      explanation:
        "Identical delays keep identical clients in step: every retry wave hits the relay at once. Jitter makes each client's delay random within the ceiling, spreading the load.",
      points: 10,
    },
    {
      id: "unhealthy-answer",
      type: "single-choice",
      prompt: "The relay responds and reports itself unhealthy (the check returns False). Under this lesson's contract, what should check_with_retry do?",
      options: [
        { id: "a", text: "Return False at once, without retrying" },
        { id: "b", text: "Retry until it returns True or attempts run out" },
        { id: "c", text: "Raise an exception" },
      ],
      correctAnswer: "a",
      explanation:
        "An unhealthy answer is a successful call that delivered bad news, not a lost call. Retries are for transient transport failures where no answer came back.",
      points: 10,
    },
    {
      id: "test-strategy",
      type: "single-choice",
      prompt: "Which test setup checks the retry delays exactly and runs in milliseconds?",
      options: [
        { id: "a", text: "Call the real relay and measure elapsed time with time.monotonic()" },
        { id: "b", text: "Inject a fake sleep that records delays, a fixed rand(), and a check that fails from a script" },
        { id: "c", text: "Assert only that the function eventually returns True" },
      ],
      correctAnswer: "b",
      explanation:
        "Injected sleep and randomness make the delays exact and the test instant. Real timing is slow and noisy, and checking only the final result would pass an implementation that retries too often or sleeps after the last attempt.",
      points: 10,
    },
  ],
});
