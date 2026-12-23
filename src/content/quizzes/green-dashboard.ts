import { QuizSchema } from "../../schemas/quiz";

/** The Green Dashboard Incident (issue 46). Reworked as an evidence-led investigation in issue 326. */
export const greenDashboardQuiz = QuizSchema.parse({
  id: "quiz-green-dashboard-01",
  title: "The Green Dashboard Incident Knowledge Check",
  description:
    "Seven questions on what a latency number measures, percentile conventions and aggregation, open-loop measurement, alert windows, and evidence.",
  passingScore: 80,
  questions: [
    {
      id: "tail",
      type: "single-choice",
      prompt:
        "Mean 72 ms, p95 about 101 ms (inclusive), objective 200 ms. Which single number reveals that the objective was broken?",
      options: [
        { id: "a", text: "The mean, 72 ms" },
        { id: "b", text: "p95, about 101 ms (inclusive)" },
        { id: "c", text: "5% of requests over 200 ms" },
      ],
      correctAnswer: "c",
      explanation:
        "The mean and p95 are both under 200 ms. Only the share over the threshold shows that 5 requests in 100 broke it.",
    },
    {
      id: "convention",
      type: "true-false",
      prompt:
        "Different percentile methods give the same p95 for the same data, so the convention does not matter.",
      correctAnswer: false,
      explanation:
        "On the Outpost's data, inclusive interpolation gives 101 ms, the exclusive method 479 ms and nearest-rank 80 ms.",
    },
    {
      id: "burn",
      type: "single-choice",
      prompt:
        "The SLO is 99.9% success, and 200 of 10,000 recent requests failed. What is the burn rate?",
      options: [
        { id: "a", text: "2×" },
        { id: "b", text: "20×" },
        { id: "c", text: "200×" },
      ],
      correctAnswer: "b",
      explanation:
        "2% failing against a 0.1% budget is 20 times the sustainable rate.",
    },
    {
      id: "windows",
      type: "single-choice",
      prompt:
        "Why require both a short and a long window before paging?",
      options: [
        { id: "a", text: "The short window shows it is happening now; the long window shows enough budget has been spent to matter" },
        { id: "b", text: "It halves the number of metrics to store" },
        { id: "c", text: "Long windows are more precise, so the short one is only a backup" },
      ],
      correctAnswer: "a",
      explanation:
        "The long window filters out mild blips; the short window lets the page clear soon after recovery. A severe enough spike can still cross the long window's threshold on its own.",
    },
    {
      id: "aggregate",
      type: "single-choice",
      prompt:
        "Two workers report p99s of 40 ms and 2,000 ms. What is the fleet's p99?",
      options: [
        { id: "a", text: "1,020 ms, their average" },
        { id: "b", text: "2,000 ms, the larger one" },
        { id: "c", text: "It cannot be known from the two p99s: merge the samples or the histogram counts" },
      ],
      correctAnswer: "c",
      explanation:
        "Percentiles do not average or combine. Histogram bucket counts do: add them, then estimate.",
    },
    {
      id: "omission",
      type: "single-choice",
      prompt:
        "During a two-second stall, a closed-loop load test reports p99 = 10 ms. Why?",
      options: [
        { id: "a", text: "The stall was too short to matter" },
        { id: "b", text: "It stopped sending while it waited, so the requests users would have sent were never measured" },
        { id: "c", text: "p99 ignores the slowest 1%" },
      ],
      correctAnswer: "b",
      explanation:
        "Measure from when each request was due. An open-loop replay shows 180 of 300 requests over 200 ms.",
    },
    {
      id: "evidence",
      type: "multiple-choice",
      prompt:
        "Users report freezes while the dashboard is green. Which are observations rather than hypotheses?",
      options: [
        { id: "a", text: "5% of the last 100 requests took longer than 200 ms" },
        { id: "b", text: "The database stalled" },
        { id: "c", text: "A slow order's trace ends at the queue" },
        { id: "d", text: "Load-balancer timeouts are missing from the application's metrics" },
      ],
      correctAnswers: ["a", "c", "d"],
      explanation:
        "Each of a, c and d was measured. 'The database stalled' is a plausible cause that nothing has shown yet.",
    },
  ],
});
