import { SimulationSchema } from "../../schemas/simulation";

export const greenDashboardSimulation = SimulationSchema.parse({
  id: "sim-green-dashboard-01",
  title: "The Green Dashboard Incident",
  description:
    "Watch one bad afternoon through four lenses: the average, percentiles, an open-loop load test, and error-budget burn rate.",
  category: "reliability",
  initialState:
    "The Outpost's API has a 200 ms latency objective and a 99.9% success objective. The status page shows average latency and monthly availability. Support is receiving reports that the app freezes.",
  learningObjective:
    "See how averages and monthly availability stay green while percentiles, threshold breaches, and burn rate show what users experience.",
  steps: [
    {
      id: "average",
      title: "The status page",
      description: "Across the last 100 requests the mean is 72 ms. Monthly availability reads 99.997%.",
      systemState: "GREEN: every dashboard tile is within its objective.",
      metrics: { mean_ms: 72, monthly_availability_pct: 99.997, support_tickets: 40 },
      explanation: "Both numbers are correct. Neither describes the slowest requests or the last hour.",
    },
    {
      id: "percentiles",
      title: "Look at the distribution",
      description: "p50 is 20 ms and p95 is 101 ms, but p99 is 525 ms and the slowest request took 3 seconds.",
      systemState: "BREACHING: 5% of requests exceed 200 ms.",
      metrics: { p50_ms: 20, p95_ms: 101, p99_ms: 525, over_200ms_pct: 5 },
      explanation: "Even p95 looked fine here. The share over the objective is what exposes the breach.",
    },
    {
      id: "closed-loop",
      title: "Reproduce it with a closed-loop test",
      description: "A load generator sends a request, waits, then sends the next. The service stalls for 2 seconds once.",
      systemState: "HIDDEN: one slow sample; p99 stays at 10 ms.",
      metrics: { p99_ms: 10, requests_over_200ms: 1 },
      explanation: "The generator stopped sending during the stall, so the queued requests were never measured.",
    },
    {
      id: "open-loop",
      title: "Replay it open-loop",
      description: "Requests are sent every 20 ms regardless. Latency is measured from when each was due.",
      systemState: "VISIBLE: 180 of 300 requests exceed 200 ms while the backlog drains.",
      metrics: { p99_ms: 1970, requests_over_200ms: 180 },
      explanation: "This is what real users, who do not wait for each other, experienced.",
    },
    {
      id: "burn",
      title: "Alert on the burn rate",
      description: "In the last 5 minutes, 20 of 1,000 requests failed; in the last hour, 200 of 12,000.",
      systemState: "PAGE: both windows burn above 14.4x the budget.",
      metrics: { short_burn_x: 20, long_burn_x: 16.7, threshold_x: 14.4, budget_days_left_at_20x: 1.5 },
      explanation: "The short window says it is happening now; the long window says it is not a blip.",
    },
  ],
});
