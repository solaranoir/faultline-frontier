import { QuizSchema } from "../../schemas/quiz";

export const fracturedWatchQuiz = QuizSchema.parse({
  id: "quiz-fractured-watch",
  title: "Watch Officer's Knowledge Check",
  description: "Concurrent checks, expected and unexpected failures, ExceptionGroup and cancellation.",
  passingScore: 75,
  questions: [
    {
      id: "round-duration",
      type: "single-choice",
      prompt: "Three independent checks take 1 s, 2 s and 3 s. How long does the round take awaited one after another, and in a TaskGroup?",
      options: [
        { id: "a", text: "6 s one after another; about 3 s in a TaskGroup" },
        { id: "b", text: "3 s either way" },
        { id: "c", text: "6 s either way, because asyncio runs one thing at a time" },
      ],
      correctAnswer: "a",
      explanation:
        "Sequential awaits add up. Concurrent tasks overlap their waiting, so the round lasts as long as the slowest check. asyncio runs one piece of Python at a time, but these checks spend their time waiting, and waits overlap.",
      points: 10,
    },
    {
      id: "expected-escapes",
      type: "single-choice",
      prompt: "In a TaskGroup round, the broker check lets ConnectionError escape its task instead of returning False. What happens to the report?",
      options: [
        { id: "a", text: "It shows broker: False and the other results" },
        { id: "b", text: "The group cancels the other checks and raises an ExceptionGroup, so the healthy results are lost" },
        { id: "c", text: "The broker check is retried automatically" },
      ],
      correctAnswer: "b",
      explanation:
        "TaskGroup treats every exception that escapes a task as unexpected. Expected operational failures must be converted to results inside the task so the round still produces a full report. TaskGroup never retries.",
      points: 10,
    },
    {
      id: "classify-failure",
      type: "multiple-choice",
      prompt: "Which of these should a health check report as False (unhealthy) rather than let escape?",
      options: [
        { id: "a", text: "The database refuses the connection" },
        { id: "b", text: "The check times out waiting for the broker" },
        { id: "c", text: "A KeyError from a typo in the check's own code" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Refused connections and timeouts are what the check exists to detect. A KeyError is a defect in the watch itself: let it escape so the round stops and the bug is seen.",
      points: 10,
    },
    {
      id: "exception-group-type",
      type: "single-choice",
      prompt: "Exactly one task in a TaskGroup raises ValueError. What does the code after async with see?",
      options: [
        { id: "a", text: "A bare ValueError" },
        { id: "b", text: "An ExceptionGroup containing the ValueError" },
        { id: "c", text: "Nothing: TaskGroup logs the error and continues" },
      ],
      correctAnswer: "b",
      explanation: "TaskGroup always raises an ExceptionGroup, even for a single failure, because several tasks could fail together. Use except* ValueError to handle it.",
      points: 10,
    },
    {
      id: "swallowed-cancel",
      type: "single-choice",
      prompt: "A check wraps its await in try/except BaseException and returns False. The service shuts down and cancels the round. What goes wrong?",
      options: [
        { id: "a", text: "Nothing: returning False is a safe default" },
        { id: "b", text: "The check swallows CancelledError, so it keeps going and the cancellation doesn't propagate as it should" },
        { id: "c", text: "Python raises a SyntaxError" },
      ],
      correctAnswer: "b",
      explanation:
        "CancelledError is a BaseException, so catching BaseException captures it. The check then returns a result to a caller that asked it to stop. Use except Exception, or narrower, and put cleanup in finally.",
      points: 10,
    },
    {
      id: "test-concurrency",
      type: "single-choice",
      prompt: "Which test proves that check_all runs the checks concurrently?",
      options: [
        { id: "a", text: "Each fake check waits on an event that is set only after every check has started, with asyncio.timeout(1) around the run" },
        { id: "b", text: "Fake checks that return instantly, asserting the result is correct" },
        { id: "c", text: "Measure that the round took less than one second on the build machine" },
      ],
      correctAnswer: "a",
      explanation:
        "A sequential implementation can never have all checks started at once, so it times out and fails. Instant fakes pass a sequential implementation, and wall-clock thresholds are flaky on busy machines.",
      points: 10,
    },
  ],
});
