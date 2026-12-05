import { QuizSchema } from "../../schemas/quiz";

export const noisyNeighborQuiz = QuizSchema.parse({
  id: "quiz-noisy-neighbor-01",
  title: "Fairness Knowledge Check",
  description:
    "Six questions on retry amplification, hedging, tenant fairness, timeouts, and starvation.",
  passingScore: 80,
  questions: [
    {
      id: "amplification",
      type: "single-choice",
      prompt:
        "A client, an API, and a backend service each make up to 3 attempts. The provider at the bottom always times out. How many provider calls can one client request cause?",
      options: [
        { id: "a", text: "9" },
        { id: "b", text: "27" },
        { id: "c", text: "3" },
      ],
      correctAnswer: "b",
      explanation: "3 × 3 × 3. Retry at one deliberate boundary and share a retry budget.",
    },
    {
      id: "hedge",
      type: "multiple-choice",
      prompt: "Which are true of hedged requests?",
      options: [
        { id: "a", text: "The slower request should be cancelled once one succeeds" },
        { id: "b", text: "They are safe for any write" },
        { id: "c", text: "They add load, so the extra request volume should be measured and bounded" },
        { id: "d", text: "The hedge is sent only if the first request is slower than a threshold" },
      ],
      correctAnswers: ["a", "c", "d"],
      explanation: "Hedging trades capacity for tail latency; writes need idempotency to be hedged at all.",
    },
    {
      id: "global-limit",
      type: "true-false",
      prompt:
        "A global concurrency limit of 50 guarantees that a small tenant gets served while a large tenant is saturating the API.",
      correctAnswer: false,
      explanation: "It protects the service, not fair access. Add per-tenant limits or tenant-aware scheduling.",
    },
    {
      id: "timeouts",
      type: "single-choice",
      prompt:
        "Three sequential calls must finish within 2 seconds in total. Which fits best?",
      options: [
        { id: "a", text: "asyncio.wait_for() with timeout=2 around each call" },
        { id: "b", text: "One async with asyncio.timeout(2) block around all three" },
        { id: "c", text: "time.sleep(2) in a separate thread" },
      ],
      correctAnswer: "b",
      explanation: "A block deadline is shared; three wait_for() calls could take up to 6 seconds.",
    },
    {
      id: "starvation",
      type: "single-choice",
      prompt:
        "Urgent jobs arrive continuously and a routine job has waited 20 minutes. Which change bounds its wait?",
      options: [
        { id: "a", text: "Give urgent jobs an even higher priority" },
        { id: "b", text: "Priority aging, reserved capacity, or a maximum-wait guarantee" },
        { id: "c", text: "Switch from asyncio.PriorityQueue to heapq" },
      ],
      correctAnswer: "b",
      explanation: "Priority decides who goes first; only a fairness policy guarantees everyone goes eventually.",
    },
    {
      id: "drr",
      type: "single-choice",
      prompt:
        "Tenant A's jobs take 10 times longer than tenant B's. With one job per turn, how is worker time split?",
      options: [
        { id: "a", text: "Evenly, since each tenant gets the same number of turns" },
        { id: "b", text: "About 10 to 1 in A's favor; deficit round-robin would share it by cost" },
        { id: "c", text: "About 10 to 1 in B's favor" },
      ],
      correctAnswer: "b",
      explanation: "Equal turns are not equal work when costs differ.",
    },
  ],
});
