import { QuizSchema } from "../../schemas/quiz";

export const greenDashboardQuiz = QuizSchema.parse({
  id: "quiz-green-dashboard-01",
  title: "Observability Knowledge Check",
  description: "Six questions on percentiles, burn rates, trace propagation, timing, and autospec.",
  passingScore: 80,
  questions: [
    {
      id: "tail",
      type: "single-choice",
      prompt:
        "Latencies are 90 × 20 ms, 5 × 80 ms, 4 × 500 ms, and 1 × 3,000 ms, with a 200 ms objective. Which number reveals the problem?",
      options: [
        { id: "a", text: "The mean, 72 ms" },
        { id: "b", text: "p95, about 101 ms (inclusive)" },
        { id: "c", text: "5% of requests over 200 ms" },
      ],
      correctAnswer: "c",
      explanation: "The mean and even p95 are under the objective. The share over the threshold is not.",
    },
    {
      id: "convention",
      type: "true-false",
      prompt: "Different percentile methods give the same p95 for the same data, so the convention does not matter.",
      correctAnswer: false,
      explanation: "On this dataset inclusive gives about 101 ms and exclusive about 479 ms. Write the convention down.",
    },
    {
      id: "burn",
      type: "single-choice",
      prompt: "The SLO is 99.9% success, and 200 of 10,000 recent requests failed. What is the burn rate?",
      options: [
        { id: "a", text: "2×" },
        { id: "b", text: "20×" },
        { id: "c", text: "200×" },
      ],
      correctAnswer: "b",
      explanation: "A 2% failure rate divided by a 0.1% budget is 20.",
    },
    {
      id: "windows",
      type: "single-choice",
      prompt: "Why require both a short and a long window before paging?",
      options: [
        { id: "a", text: "The short window shows it is happening now; the long window shows it is not a brief blip" },
        { id: "b", text: "It halves the number of metrics to store" },
        { id: "c", text: "Long windows are more precise, so the short one is only a backup" },
      ],
      correctAnswer: "a",
      explanation: "Together they avoid paging for spikes and for incidents that have already recovered.",
    },
    {
      id: "trace",
      type: "multiple-choice",
      prompt: "A request publishes an event that a worker processes later. What keeps the trace connected and safe?",
      options: [
        { id: "a", text: "A traceparent header carried in the message" },
        { id: "b", text: "The worker continuing the trace from that header" },
        { id: "c", text: "Copying the customer's email onto every span for searchability" },
        { id: "d", text: "Copying the order ID onto spans" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation: "Business identifiers help debugging; personal data does not belong in spans.",
    },
    {
      id: "autospec",
      type: "single-choice",
      prompt: "Code calls gateway.charge(\"acct-123\") but the real method needs an amount. With patch.object(..., autospec=True), the test:",
      options: [
        { id: "a", text: "Passes, because the mock accepts any call" },
        { id: "b", text: "Fails with TypeError, as production would" },
        { id: "c", text: "Calls the real gateway" },
      ],
      correctAnswer: "b",
      explanation: "autospec copies the real signature onto the mock.",
    },
  ],
});
