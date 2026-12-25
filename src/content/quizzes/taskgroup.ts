import { QuizSchema } from "../../schemas/quiz";

export const taskGroupQuiz = QuizSchema.parse({
  id: "quiz-taskgroup",
  title: "Posse Knowledge Check",
  description: "Structured concurrency with asyncio.TaskGroup.",
  passingScore: 75,
  questions: [
    {
      id: "child-raises",
      type: "single-choice",
      prompt: "What happens when a TaskGroup child raises ConnectionError?",
      options: [
        { id: "a", text: "Its siblings always keep running" },
        { id: "b", text: "The exception is silently ignored" },
        { id: "c", text: "Unfinished siblings are cancelled and awaited" },
      ],
      correctAnswer: "c",
      explanation:
        "TaskGroup manages the lifetime of its children, including cleanup on failure.",
      points: 10,
    },
    {
      id: "exception-type",
      type: "single-choice",
      prompt: "What does the caller of the async with block receive?",
      options: [
        { id: "a", text: "The bare ConnectionError" },
        { id: "b", text: "An ExceptionGroup containing the ConnectionError" },
        { id: "c", text: "asyncio.CancelledError" },
      ],
      correctAnswer: "b",
      explanation: "TaskGroup wraps child failures in an ExceptionGroup; handle it with except*.",
      points: 10,
    },
    {
      id: "finally-runs",
      type: "true-false",
      prompt: "A cancelled sibling's finally block still runs before the TaskGroup exits.",
      correctAnswer: true,
      explanation: "Cancellation is delivered as an exception at the sibling's next await, so its finally block is entered, and the group waits for it to finish. Cleanup that awaits can still fail, so test that it completed.",
      points: 10,
    },
    {
      id: "partial-success",
      type: "multiple-choice",
      prompt: "You want results from every task that succeeds, even if some fail. Which approaches fit?",
      options: [
        { id: "a", text: "Catch exceptions inside each child and return a result object" },
        { id: "b", text: "Use asyncio.gather(..., return_exceptions=True) deliberately" },
        { id: "c", text: "Swallow CancelledError in every child" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Default TaskGroup behavior is all-or-nothing. Swallowing CancelledError doesn't give partial results: the task ignores the cancellation request and the group still raises the original failure.",
      points: 10,
    },
    {
      id: "swallow",
      type: "true-false",
      prompt:
        "If a TaskGroup child catches CancelledError and keeps working, the group still finishes immediately after the first failure.",
      correctAnswer: false,
      explanation:
        "The group waits for every child, so the stubborn task delays it and may perform side effects after the failure.",
      points: 10,
    },
  ],
});
