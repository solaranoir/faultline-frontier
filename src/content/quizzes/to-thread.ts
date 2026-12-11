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
        "Cancellation does not forcibly stop synchronous code already executing in a thread; it only removes a call that is still queued. A running call finishes, side effects included, and its result is discarded.",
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
      explanation: "The default executor has a bounded number of workers, but its queue is unbounded: extra work waits behind busy threads, getting slower rather than failing.",
      points: 10,
    },
    {
      id: "caller-timeout",
      type: "single-choice",
      prompt: "A handler runs await asyncio.wait_for(asyncio.to_thread(post_to_ledger, entry), 2). The legacy write takes 5 seconds. What happens?",
      options: [
        { id: "a", text: "The write is stopped after 2 seconds and nothing is recorded" },
        { id: "b", text: "The handler gets a timeout after 2 seconds, but the write keeps running and may still be recorded" },
        { id: "c", text: "wait_for waits the full 5 seconds, because threads ignore timeouts" },
      ],
      correctAnswer: "b",
      explanation:
        "A caller's timeout ends the wait, not the work: the thread finishes the write after the handler has reported a timeout. Only a timeout the blocking code enforces itself, such as the driver's own timeout argument, stops the operation.",
      points: 10,
    },
  ],
});
