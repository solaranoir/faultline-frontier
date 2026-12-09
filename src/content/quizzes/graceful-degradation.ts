import { QuizSchema } from "../../schemas/quiz";

export const gracefulDegradationQuiz = QuizSchema.parse({
  id: "quiz-graceful-degradation",
  title: "Degradation Knowledge Check",
  description: "When should a service serve stale data, and when must it refuse?",
  passingScore: 75,
  questions: [
    {
      id: "appropriate-degradation",
      type: "single-choice",
      prompt: "The forecast API is down. Which response is an appropriate graceful degradation?",
      options: [
        { id: "a", text: "Approve a payment using an old cached balance" },
        { id: "b", text: "Show a cached forecast clearly labeled as stale" },
        { id: "c", text: "Invent a plausible forecast value" },
      ],
      correctAnswer: "b",
      explanation:
        "Degradation must preserve correctness. Informational data can be stale if it is labeled.",
      points: 10,
    },
    {
      id: "fail-closed",
      type: "true-false",
      prompt:
        "If a balance lookup times out, a payment authorization endpoint should fail closed and refuse the payment.",
      correctAnswer: true,
      explanation:
        "An unknown balance cannot safely justify an approval. The safe outcome is a retryable 'authorization unavailable' refusal, which is different from a denial for insufficient funds.",
      points: 10,
    },
    {
      id: "label-stale",
      type: "multiple-choice",
      prompt: "Which details should a stale fallback response carry?",
      options: [
        { id: "a", text: "A stale flag" },
        { id: "b", text: "When the data was originally fetched" },
        { id: "c", text: "A guarantee that the data is still accurate" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "The consumer needs to know the data is stale and how old it is, so the response keeps the original fetch time. No guarantee of accuracy is possible, and data older than the maximum staleness should not be served at all.",
      points: 10,
    },
    {
      id: "blanket-fallback",
      type: "single-choice",
      prompt: "Why is a shared HTTP client that falls back to cache on every error risky?",
      options: [
        { id: "a", text: "Caches are always slower than the network" },
        { id: "b", text: "It applies degradation to operations that must fail closed" },
        { id: "c", text: "HTTP clients cannot read from caches" },
      ],
      correctAnswer: "b",
      explanation:
        "Degradation policy belongs to the operation, because only the operation knows whether stale data is safe.",
      points: 10,
    },
  ],
});
