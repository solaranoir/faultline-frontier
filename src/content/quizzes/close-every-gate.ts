import { QuizSchema } from "../../schemas/quiz";

/** Close Every Gate: Dynamic Async Resource Management with AsyncExitStack (issue 324). */
export const closeEveryGateQuiz = QuizSchema.parse({
  id: "quiz-close-every-gate",
  title: "AsyncExitStack Knowledge Check",
  description:
    "Five questions on partial acquisition, cleanup order, failing cleanup, cancellation and ownership transfer.",
  passingScore: 80,
  questions: [
    {
      id: "exit-stack",
      type: "single-choice",
      prompt:
        "Inside an AsyncExitStack, connections db1 and db2 open and db3 raises during __aenter__. What happens?",
      options: [
        { id: "a", text: "db1 and db2 stay open until garbage collection" },
        { id: "b", text: "db2 then db1 are closed, and the error propagates" },
        { id: "c", text: "The error is suppressed and the block continues" },
      ],
      correctAnswer: "b",
      explanation:
        "Everything entered so far is exited in reverse order.",
    },
    {
      id: "callback-order",
      type: "single-choice",
      prompt:
        "A metrics flush is registered with push_async_callback before three connections are entered. When does it run?",
      options: [
        { id: "a", text: "First, before any connection closes" },
        { id: "b", text: "Last, after every connection has closed" },
        { id: "c", text: "Only if the block succeeds" },
      ],
      correctAnswer: "b",
      explanation:
        "Exits run newest first, so the first thing registered runs last, on every exit path.",
    },
    {
      id: "cleanup-failure",
      type: "single-choice",
      prompt:
        "The work raises ValueError and then one connection's __aexit__ raises OSError. What does the caller see?",
      options: [
        { id: "a", text: "The ValueError; the OSError is dropped" },
        { id: "b", text: "The OSError, with the ValueError as its __context__, and the other connections still closed" },
        { id: "c", text: "Both are lost and the block returns None" },
      ],
      correctAnswer: "b",
      explanation:
        "The stack keeps unwinding after a failing exit, and exception chaining keeps the original failure.",
    },
    {
      id: "cancellation",
      type: "true-false",
      prompt:
        "If the task running an AsyncExitStack block is cancelled, its resources stay open until the event loop closes.",
      correctAnswer: false,
      explanation:
        "CancelledError unwinds through the stack like any exception, so every entered resource is exited.",
    },
    {
      id: "pop-all",
      type: "single-choice",
      prompt:
        "Why call stack.pop_all() as the last statement inside async with AsyncExitStack() as stack?",
      options: [
        { id: "a", text: "To close everything early" },
        { id: "b", text: "To hand the open resources to the caller only once all of them opened" },
        { id: "c", text: "To suppress exceptions" },
      ],
      correctAnswer: "b",
      explanation:
        "If anything fails before pop_all(), the original stack closes what opened. After it, the caller owns the new stack.",
    },
  ],
});
