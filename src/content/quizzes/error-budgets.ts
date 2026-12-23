import { QuizSchema } from "../../schemas/quiz";

/** The Burning Ledger: Error Budgets and Multi-Window Alerting (issue 326). */
export const errorBudgetsQuiz = QuizSchema.parse({
  id: "quiz-error-budgets",
  title: "The Burning Ledger Knowledge Check",
  description:
    "Six questions on SLIs and budgets, burn rate, deriving thresholds, two-window alerting, and silence and sparse traffic.",
  passingScore: 75,
  questions: [
    {
      id: "eligible",
      type: "single-choice",
      prompt:
        "Which request should count as bad for an availability SLI?",
      options: [
        { id: "a", text: "A 404 for an order that does not exist" },
        { id: "b", text: "A 503 from the service" },
        { id: "c", text: "A failed health-check probe" },
        { id: "d", text: "A request that succeeded in 900 ms" },
      ],
      correctAnswer: "b",
      explanation:
        "A 404 is the service doing its job, a probe is not a user, and a slow success belongs to a latency SLI, not to availability.",
    },
    {
      id: "budget-left",
      type: "single-choice",
      prompt:
        "The burn rate is 20x on a 30-day, 99.9% objective, and 60% of this month's budget is already spent. At constant traffic, how long until it is gone?",
      options: [
        { id: "a", text: "1.5 days" },
        { id: "b", text: "14.4 hours" },
        { id: "c", text: "36 hours" },
        { id: "d", text: "30 days" },
      ],
      correctAnswer: "b",
      explanation:
        "Hours left = unspent fraction × window hours / burn rate = 0.4 × 720 / 20 = 14.4. A day and a half is the answer only for an untouched budget.",
    },
    {
      id: "threshold",
      type: "single-choice",
      prompt:
        "Your policy pages when 5% of a 30-day budget is spent within six hours. What burn rate is that?",
      options: [
        { id: "a", text: "14.4" },
        { id: "b", text: "6" },
        { id: "c", text: "1" },
        { id: "d", text: "0.05" },
      ],
      correctAnswer: "b",
      explanation:
        "0.05 × 720 hours / 6 hours = 6. The 14.4 threshold is 2% in one hour.",
    },
    {
      id: "short-window",
      type: "single-choice",
      prompt:
        "The page policy's long window is 60 minutes. Why pair it with a 5-minute window rather than a second long one?",
      options: [
        { id: "a", text: "So the page starts only while the burn is still happening, and clears within minutes of recovery" },
        { id: "b", text: "Because metrics are scraped every five minutes" },
        { id: "c", text: "So that the short window can page on its own" },
      ],
      correctAnswer: "a",
      explanation:
        "The long window decides whether enough budget has been spent to matter. The short window, about a twelfth of it, shows it is still happening, so the alert neither fires late nor lingers for most of an hour.",
    },
    {
      id: "spike",
      type: "true-false",
      prompt:
        "With a 60-minute and a 5-minute window at 14.4x, a spike that lasts only five minutes can never page.",
      correctAnswer: false,
      explanation:
        "Five minutes of total outage burns 83x over the hour, well above 14.4, so it pages. Only spikes too mild to matter over the hour are held back.",
    },
    {
      id: "silence",
      type: "multiple-choice",
      prompt:
        "At night, a service gets very little traffic, and sometimes its metrics stop arriving. Which are sound policies?",
      options: [
        { id: "a", text: "Require a minimum number of requests in a window before its burn rate counts" },
        { id: "b", text: "Alert separately when no data arrives at all" },
        { id: "c", text: "Treat zero requests as a 0x burn, which means healthy" },
        { id: "d", text: "Page on any single failure, because the rate is so high" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Zero requests burn nothing, so silence looks healthy to a burn-rate alert: alert on missing data. One failure in a handful of requests is a huge rate but little evidence.",
    },
  ],
});
