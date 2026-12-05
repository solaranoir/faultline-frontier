import { QuizSchema } from "../../schemas/quiz";

export const adaptiveLimitsQuiz = QuizSchema.parse({
  id: "quiz-adaptive-limits-01",
  title: "Measured Reactions Knowledge Check",
  description:
    "Six questions on load testing, retry budgets, pool sizing, adaptive limits, semaphores, and context.",
  passingScore: 80,
  questions: [
    {
      id: "omission",
      type: "single-choice",
      prompt:
        "A load test sends each request only after the previous response arrives. The service stalls for 5 s. What does the test report?",
      options: [
        { id: "a", text: "Hundreds of slow requests, like real users would see" },
        { id: "b", text: "One slow request, because it stopped sending during the stall" },
        { id: "c", text: "An error, because the service stalled" },
      ],
      correctAnswer: "b",
      explanation:
        "That is coordinated omission. Use an open-loop generator and measure from the intended send time.",
    },
    {
      id: "budget",
      type: "multiple-choice",
      prompt: "A service has a 10% retry budget. Which are true?",
      options: [
        { id: "a", text: "1,000 original requests allow at most about 100 retries" },
        { id: "b", text: "When the budget is empty, failures are returned without another attempt" },
        { id: "c", text: "Unused budget should accumulate without limit for later outages" },
        { id: "d", text: "Several workers need a shared, atomically updated budget" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation: "A cap on the balance stops a quiet period from building up a retry burst.",
    },
    {
      id: "pool",
      type: "true-false",
      prompt:
        "If a database is saturated, doubling the application's connection pool will roughly double its throughput.",
      correctAnswer: false,
      explanation: "Past the peak, more concurrent queries add contention and reduce useful work.",
    },
    {
      id: "lower-limit",
      type: "single-choice",
      prompt:
        "An adaptive limit drops from 40 to 20 while 35 requests are running. What should happen to those 35?",
      options: [
        { id: "a", text: "Cancel 15 of them immediately" },
        { id: "b", text: "Let them finish; admit new requests only when fewer than 20 are running" },
        { id: "c", text: "Restart all 35 under the new limit" },
      ],
      correctAnswer: "b",
      explanation: "The limit controls admission; cancelling running work wastes it.",
    },
    {
      id: "semaphore",
      type: "single-choice",
      prompt:
        "A worker calls await semaphore.acquire(), does its work, then calls semaphore.release(). The task is cancelled during the work. What happens?",
      options: [
        { id: "a", text: "The permit is released automatically" },
        { id: "b", text: "The permit is leaked: the semaphore has one fewer permit from now on" },
        { id: "c", text: "The semaphore raises an error on the next acquire()" },
      ],
      correctAnswer: "b",
      explanation: "Use async with semaphore, which releases on exceptions and cancellation.",
    },
    {
      id: "context",
      type: "multiple-choice",
      prompt: "A request handler sets a trace ID ContextVar and starts three child tasks. Which are true?",
      options: [
        { id: "a", text: "Each child sees the request's trace ID" },
        { id: "b", text: "A child that sets the variable changes the parent's value too" },
        { id: "c", text: "Resetting the token in a finally clause stops the value leaking into later work" },
        { id: "d", text: "The trace ID reaches other services automatically" },
      ],
      correctAnswers: ["a", "c"],
      explanation: "Children copy the context at creation; across processes the ID must travel in headers or metadata.",
    },
  ],
});
