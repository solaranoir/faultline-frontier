import { QuizSchema } from "../../schemas/quiz";

/** Issue 325: one question kept from Out of Time, five added. */
export const concurrencyLimitsQuiz = QuizSchema.parse({
  id: "quiz-concurrency-limits",
  title: "Concurrency Limits Knowledge Check",
  description: "Six questions on shared semaphores, permits, throughput, timeouts and testing.",
  passingScore: 75,
  questions: [
    {
      id: "per-call-semaphore",
      type: "single-choice",
      prompt:
        "A function does async with asyncio.Semaphore(3): around its database query, creating the semaphore on that line. Thirty tasks call it at once. How many queries run concurrently?",
      options: [
        { id: "a", text: "3" },
        { id: "b", text: "30: each call creates its own semaphore, so nothing is shared" },
        { id: "c", text: "1, because semaphores serialise access" },
      ],
      correctAnswer: "b",
      explanation: "A limit only works if every caller shares the same semaphore. Create one per dependency and pass it around.",
    },
    {
      id: "semaphore-not-rate-limiter",
      type: "single-choice",
      prompt: "A dependency allows 50 requests per second. Is asyncio.Semaphore(5) enough to stay within that limit?",
      options: [
        { id: "a", text: "Yes, five slots means at most five requests per second" },
        { id: "b", text: "No, it limits concurrent requests, not their rate" },
        { id: "c", text: "Yes, if every request has a timeout" },
      ],
      correctAnswer: "b",
      explanation:
        "With 10 ms calls, five slots allow about 500 requests per second. Use a rate limiter such as a token bucket for request frequency.",
    },
    {
      id: "throughput",
      type: "single-choice",
      prompt: "Three permits, and each query takes 100 ms instead of the usual 10 ms. Roughly what happens to throughput?",
      options: [
        { id: "a", text: "It stays at about 300 queries per second" },
        { id: "b", text: "It falls to about 30 queries per second, and the queue grows" },
        { id: "c", text: "It rises, because the semaphore admits more tasks" },
      ],
      correctAnswer: "b",
      explanation: "Throughput is roughly concurrency divided by latency: 3 / 0.1 s is 30 per second. Slower calls mean longer queues.",
    },
    {
      id: "permit-release",
      type: "multiple-choice",
      prompt: "With async with semaphore:, in which cases is the permit given back?",
      options: [
        { id: "a", text: "The operation returns normally" },
        { id: "b", text: "The operation raises an exception" },
        { id: "c", text: "The task is cancelled while inside the block" },
        { id: "d", text: "Only when the caller calls release() explicitly" },
      ],
      correctAnswers: ["a", "b", "c"],
      explanation: "async with releases on every exit path. Acquiring by hand means you must release in a finally yourself.",
    },
    {
      id: "timeout-placement",
      type: "single-choice",
      prompt: "A request has 300 ms left. Where should that budget be enforced if the call must first wait for a permit?",
      options: [
        { id: "a", text: "Only around the query, after the permit is acquired" },
        { id: "b", text: "Around the wait for the permit and the query together, because queueing is time the caller waits too" },
        { id: "c", text: "Nowhere: semaphores make timeouts unnecessary" },
      ],
      correctAnswer: "b",
      explanation:
        "A per-query timeout inside the semaphore protects the permit; the request's budget must include the queue. Often you want both.",
    },
    {
      id: "deterministic-test",
      type: "single-choice",
      prompt: "Which test proves that no more than two operations run at once?",
      options: [
        { id: "a", text: "Start ten tasks, call await asyncio.sleep(0) once, and count how many are active" },
        { id: "b", text: "Have each fake operation set an entered event and wait on a release event; wait for two entered events, check no third starts, then release one and wait for exactly one more" },
        { id: "c", text: "Run the real database and check its logs" },
      ],
      correctAnswer: "b",
      explanation:
        "Explicit signals make the test independent of how the scheduler orders tasks. A single sleep(0) assumes every task has already reached the semaphore.",
    },
  ],
});
