import { QuizSchema } from "../../schemas/quiz";

export const toThreadQuiz = QuizSchema.parse({
  id: "quiz-to-thread",
  title: "Trail Knowledge Check",
  description: "Blocking calls, worker threads, and the limits of cancellation.",
  passingScore: 75,
  questions: [
    {
      id: "cancel-guarantee",
      type: "single-choice",
      prompt: "What does cancelling the coroutine awaiting asyncio.to_thread guarantee?",
      options: [
        { id: "a", text: "The underlying thread is forcibly terminated" },
        { id: "b", text: "The thread may continue even though the awaiter is cancelled" },
        { id: "c", text: "The operation becomes durable" },
      ],
      correctAnswer: "b",
      explanation:
        "Cancellation does not forcibly stop synchronous code already executing in a thread.",
      points: 10,
    },
    {
      id: "async-def-blocking",
      type: "true-false",
      prompt: "Calling time.sleep(2) inside an async def function blocks the event loop.",
      correctAnswer: true,
      explanation: "async def does not make synchronous calls non-blocking. Use await asyncio.sleep or to_thread.",
      points: 10,
    },
    {
      id: "good-fit",
      type: "multiple-choice",
      prompt: "Which are good candidates for asyncio.to_thread?",
      options: [
        { id: "a", text: "A blocking file read from a legacy library" },
        { id: "b", text: "A synchronous HTTP call you can't replace yet" },
        { id: "c", text: "A long CPU-bound numerical loop in pure Python" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Threads suit blocking I/O. CPU-bound pure Python work is better in a process pool.",
      points: 10,
    },
    {
      id: "pool-limit",
      type: "single-choice",
      prompt: "Every default executor thread is busy with slow calls. What happens to a new to_thread call?",
      options: [
        { id: "a", text: "It waits until a worker thread is free" },
        { id: "b", text: "Python creates unlimited new threads" },
        { id: "c", text: "It runs directly on the event loop" },
      ],
      correctAnswer: "a",
      explanation: "The default executor is bounded; extra work queues behind busy threads.",
      points: 10,
    },
  ],
});
