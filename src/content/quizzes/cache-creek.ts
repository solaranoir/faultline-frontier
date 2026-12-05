import { QuizSchema } from "../../schemas/quiz";

export const cacheCreekQuiz = QuizSchema.parse({
  id: "quiz-cache-creek-01",
  title: "Bounded Resources Knowledge Check",
  description:
    "Seven questions on herds, global limits, pools, stampedes, shedding, asyncio.wait, and memory growth.",
  passingScore: 80,
  questions: [
    {
      id: "global-limit",
      type: "single-choice",
      prompt:
        "Five instances each use asyncio.Semaphore(10). How many concurrent requests can the provider receive?",
      options: [
        { id: "a", text: "10" },
        { id: "b", text: "20" },
        { id: "c", text: "50" },
      ],
      correctAnswer: "c",
      explanation: "Each semaphore only coordinates its own event loop; a global limit needs a shared enforcer.",
    },
    {
      id: "jitter-vs-cap",
      type: "single-choice",
      prompt: "After a recovery, what does a concurrency limit guarantee that jitter alone does not?",
      options: [
        { id: "a", text: "A hard ceiling on simultaneous requests" },
        { id: "b", text: "Lower average latency" },
        { id: "c", text: "Fewer total requests" },
      ],
      correctAnswer: "a",
      explanation: "Jitter spreads requests out on average; only a limit caps the peak.",
    },
    {
      id: "pool",
      type: "multiple-choice",
      prompt:
        "A pool has pool_size=3, max_overflow=0, pool_timeout=1, and all three connections are checked out. Which are true?",
      options: [
        { id: "a", text: "A fourth request waits up to 1 s, then raises a timeout error" },
        { id: "b", text: "A fourth request opens a temporary fourth connection" },
        { id: "c", text: "Holding a connection during a slow external API call makes this more likely" },
        { id: "d", text: "Measuring acquisition time separately from query time helps diagnose it" },
      ],
      correctAnswers: ["a", "c", "d"],
      explanation: "max_overflow=0 forbids extra connections, so waits are bounded by pool_timeout.",
    },
    {
      id: "coalesce-fail",
      type: "true-false",
      prompt:
        "If a coalesced fetch fails, the cache should store the error so the next 100 requests do not retry immediately.",
      correctAnswer: false,
      explanation:
        "Every waiter sees the error, but nothing is cached, so the next request can try again. Protect the upstream with a cap or backoff, not by caching failures forever.",
    },
    {
      id: "shed",
      type: "single-choice",
      prompt:
        "A service is limited to 50 in-flight requests and receives 200 at once. What should the other 150 get?",
      options: [
        { id: "a", text: "Queued without a limit until capacity frees up" },
        { id: "b", text: "An immediate 503 with Retry-After, before any side effects" },
        { id: "c", text: "A 200 with an empty body" },
      ],
      correctAnswer: "b",
      explanation: "Rejecting quickly keeps the accepted requests fast and lets the service recover without a restart.",
    },
    {
      id: "wait",
      type: "multiple-choice",
      prompt: "After done, pending = await asyncio.wait(tasks, timeout=2), which steps are needed?",
      options: [
        { id: "a", text: "Cancel the pending tasks" },
        { id: "b", text: "Await the cancelled tasks so they have really stopped" },
        { id: "c", text: "Read exceptions from done tasks instead of assuming success" },
        { id: "d", text: "Nothing: wait() cancels pending tasks itself" },
      ],
      correctAnswers: ["a", "b", "c"],
      explanation: "wait() never cancels anything; it only reports which tasks finished in time.",
    },
    {
      id: "tracemalloc",
      type: "single-choice",
      prompt:
        "Memory grows by 2 MB during the first batch of requests and by almost nothing in each later batch. What does that suggest?",
      options: [
        { id: "a", text: "A leak that grows with every request" },
        { id: "b", text: "One-time initialization, such as a cache or lookup table" },
        { id: "c", text: "tracemalloc is not working" },
      ],
      correctAnswer: "b",
      explanation: "A leak keeps growing from batch to batch; compare later batches, not the first.",
    },
  ],
});
