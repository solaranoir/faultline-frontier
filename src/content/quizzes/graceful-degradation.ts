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
    {
      id: "expired-cache",
      type: "single-choice",
      prompt:
        "The forecast API times out. The only cached forecast is 9 hours old, and the dashboard's maximum staleness is 6 hours. What should the dashboard show?",
      options: [
        { id: "a", text: "The cached forecast, labeled as stale with its age" },
        { id: "b", text: "That the forecast is unavailable right now" },
        { id: "c", text: "The cached forecast, relabeled with the current time" },
      ],
      correctAnswer: "b",
      explanation:
        "A copy past the maximum staleness has expired, and an expired copy is treated like no copy: the dashboard reports the forecast as unavailable. Relabeling old data with the current time hides its age.",
      points: 10,
    },
    {
      id: "test-fail-closed",
      type: "single-choice",
      prompt:
        "A test makes the ledger time out and calls pay(). Which assertion proves the payment failed closed?",
      options: [
        { id: "a", text: "pay() raised an exception" },
        { id: "b", text: "pay() returned Decision.DENIED" },
        { id: "c", text: "pay() raised AuthorizationUnavailable, and the fake gateway recorded no capture" },
      ],
      correctAnswer: "c",
      explanation:
        "Failing closed means the protected operation never ran, so the test must check what reached the gateway, not only what the caller saw. Any exception is too weak, since it could come after a capture, and DENIED would wrongly report insufficient funds when the balance is unknown.",
      points: 10,
    },
  ],
});
