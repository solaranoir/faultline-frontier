import { QuizSchema } from "../../schemas/quiz";

export const controllingDownstreamWorkQuiz = QuizSchema.parse({
  id: "quiz-controlling-downstream-work-01",
  title: "Controlling Downstream Work Knowledge Check",
  description:
    "Seven questions on retry amplification, coalescing, adaptive limits, timeouts, contextvars, and async generators.",
  passingScore: 80,
  questions: [
    {
      id: "amplification",
      type: "single-choice",
      prompt: "Three layers each make up to 3 attempts. How many calls can one request make to the bottom dependency?",
      options: [
        { id: "a", text: "9" },
        { id: "b", text: "27" },
        { id: "c", text: "3" },
      ],
      correctAnswer: "b",
      explanation: "3 × 3 × 3. A shared retry budget or retrying at one layer only prevents it.",
    },
    {
      id: "coalescing",
      type: "single-choice",
      prompt: "100 concurrent cache misses for the same key hit a singleflight. How many provider calls?",
      options: [
        { id: "a", text: "1" },
        { id: "b", text: "100" },
        { id: "c", text: "It depends on the number of CPU cores" },
      ],
      correctAnswer: "a",
      explanation: "The first miss starts the fetch; the others await the same result.",
    },
    {
      id: "coalescing-failure",
      type: "multiple-choice",
      prompt: "The shared fetch for a key times out. Which are correct?",
      options: [
        { id: "a", text: "Every waiter receives the error" },
        { id: "b", text: "The error is cached for the full TTL" },
        { id: "c", text: "The next caller starts a fresh fetch" },
        { id: "d", text: "Other keys are blocked until it recovers" },
      ],
      correctAnswers: ["a", "c"],
      explanation: "Do not cache failures, and keep keys independent.",
    },
    {
      id: "aimd",
      type: "single-choice",
      prompt: "An AIMD limiter sees latency above target. What does it do?",
      options: [
        { id: "a", text: "Adds 1 to the limit" },
        { id: "b", text: "Halves the limit" },
        { id: "c", text: "Resets to the maximum" },
      ],
      correctAnswer: "b",
      explanation: "Multiplicative decrease backs off fast; additive increase probes back slowly.",
    },
    {
      id: "timeout",
      type: "single-choice",
      prompt: "What does asyncio.timeout(2.0) raise outside the block when the deadline expires?",
      options: [
        { id: "a", text: "CancelledError" },
        { id: "b", text: "TimeoutError" },
        { id: "c", text: "Nothing; it returns None" },
      ],
      correctAnswer: "b",
      explanation: "It cancels the work inside and converts that cancellation into TimeoutError.",
    },
    {
      id: "contextvars",
      type: "true-false",
      prompt: "Two concurrent requests that set the same ContextVar in middleware can see each other's values.",
      correctAnswer: false,
      explanation: "Each request runs in its own task with its own copy of the context. Reset the token anyway.",
    },
    {
      id: "agen",
      type: "single-choice",
      prompt: "A loop does async for row in stream: ... break. When does the generator's finally block run?",
      options: [
        { id: "a", text: "Immediately at the break" },
        { id: "b", text: "Only when the generator is closed (aclose(), aclosing(), or garbage collection)" },
        { id: "c", text: "Never" },
      ],
      correctAnswer: "b",
      explanation: "Use contextlib.aclosing() so cleanup happens at a predictable point.",
    },
  ],
});
