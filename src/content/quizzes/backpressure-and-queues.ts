import { QuizSchema } from "../../schemas/quiz";

/** Issue 322: two questions moved from Accepting Work Isn't Finishing It, four added. */
export const backpressureAndQueuesQuiz = QuizSchema.parse({
  id: "quiz-backpressure-and-queues",
  title: "Backpressure and Bounded Queues Knowledge Check",
  description:
    "Six questions on overload arithmetic, full-queue policies, queue accounting and testing backpressure.",
  passingScore: 75,
  questions: [
    {
      id: "queue-growth",
      type: "single-choice",
      prompt:
        "Spots arrive at 1,000 per second and are stored at 600 per second. How large is an unbounded queue after 30 seconds?",
      options: [
        { id: "a", text: "400" },
        { id: "b", text: "12,000" },
        { id: "c", text: "18,000" },
        {
          id: "d",
          text: "It stays small, because the writer keeps up most of the time",
        },
      ],
      correctAnswer: "b",
      explanation:
        "The queue grows by the rate gap, 1,000 − 600 = 400 per second: 400 × 30 = 12,000.",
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
      id: "full-queue-policy",
      type: "single-choice",
      prompt:
        "A public HTTP API puts submissions on a bounded queue. Callers time out after 2 seconds. What should it do when the queue is full?",
      options: [
        { id: "a", text: "await queue.put() until there is room" },
        {
          id: "b",
          text: "Use put_nowait(), catch QueueFull and return an explicit rejection such as 503 with Retry-After",
        },
        { id: "c", text: "Switch to an unbounded queue during peaks" },
        { id: "d", text: "Drop the submission without telling anyone" },
      ],
      correctAnswer: "b",
      explanation:
        "Callers that can't wait should get an immediate, counted rejection. Blocking would only time them out; silent drops are data loss.",
    },
    {
      id: "capacity-vs-workers",
      type: "single-choice",
      prompt:
        "Two workers store 600 items per second between them. What happens to throughput if you raise the queue's maxsize from 10 to 1,000?",
      options: [
        { id: "a", text: "It rises, because more items fit in the queue" },
        {
          id: "b",
          text: "It stays at 600 per second; only more or faster workers raise it, while waiting time and memory grow",
        },
        { id: "c", text: "It falls to zero" },
      ],
      correctAnswer: "b",
      explanation:
        "Capacity bounds waiting work, not active work. A larger queue only lets items wait longer.",
    },
    {
      id: "task-done",
      type: "single-choice",
      prompt: "What does asyncio.Queue.task_done() tell you?",
      options: [
        { id: "a", text: "The item was processed successfully" },
        {
          id: "b",
          text: "The consumer finished with the item, successfully or not",
        },
        { id: "c", text: "The item was written to durable storage" },
      ],
      correctAnswer: "b",
      explanation:
        "It is bookkeeping for join(). Call it for failed items too, and record success and failure separately.",
    },
    {
      id: "blocking-test",
      type: "single-choice",
      prompt:
        "Which test actually shows that a full queue makes the producer wait?",
      options: [
        {
          id: "a",
          text: "Put 100 items with a consumer that calls sleep(0), and assert qsize() never exceeded maxsize",
        },
        {
          id: "b",
          text: "Fill the queue, start put() in a task, let the loop run and assert the task is not done; then take one item and assert it completes",
        },
        { id: "c", text: "Measure how long put() takes with time.monotonic()" },
      ],
      correctAnswer: "b",
      explanation:
        "Create the blocked condition and observe it directly, before and after making room. Option a passes even if the producer never waited.",
    },
  ],
});
