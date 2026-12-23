import { SimulationSchema } from "../../schemas/simulation";

/** The Green Dashboard Incident (issue 46). Reworked as an evidence-led investigation in issue 326. */
export const greenDashboardSimulation = SimulationSchema.parse({
  id: "sim-green-dashboard-01",
  title: "The Green Dashboard Incident",
  description:
    "Investigate forty freeze reports against a green status page, separating what each measurement shows from what it does not.",
  category: "reliability",
  initialState:
    "The Outpost's API has a 200 ms latency objective and a 99.9% success objective. The status page shows average latency and monthly availability. Support has forty tickets saying the app freezes.",
  learningObjective:
    "Gather evidence that captures what users experienced, tell latency from availability, and keep hypotheses apart from observations.",
  steps: [
    {
      id: "dashboard",
      title: "Evidence 1: the status page",
      description:
        "Across the last 100 requests the mean is 72 ms. Monthly availability reads 99.997%.",
      systemState:
        "GREEN: every tile is within its objective. Observation, not conclusion: neither number describes the slowest requests or the last hour.",
      metrics: { mean_ms: 72, monthly_availability_pct: 99.997, support_tickets: 40 },
      explanation:
        "Both numbers are correct. The question is what they leave out.",
    },
    {
      id: "distribution",
      title: "Evidence 2: the distribution",
      description:
        "p50 is 20 ms and p95 is 101 ms, but p99 is 525 ms, the slowest request took 3 seconds, and 5% of requests exceeded 200 ms.",
      systemState:
        "LATENCY BREACH: 5 of 100 requests broke the objective, though p95 alone looked fine.",
      metrics: { p50_ms: 20, p95_ms: 101, p99_ms: 525, over_200ms_pct: 5 },
      explanation:
        "This is a latency finding. Availability is a separate question with a separate SLI.",
    },
    {
      id: "replay",
      title: "Evidence 3: an open-loop replay",
      description:
        "A closed-loop test saw one slow sample during a two-second stall. Replayed open-loop, with requests due every 20 ms, latency is measured from when each was due.",
      systemState:
        "BACKLOG: 180 of 300 requests exceed 200 ms while the queue drains; the closed loop's p99 was 10 ms.",
      metrics: { closed_loop_p99_ms: 10, open_loop_p99_ms: 1970, requests_over_200ms: 180 },
      explanation:
        "The closed loop never sent the requests it would have sent during the stall, so it never measured them.",
    },
    {
      id: "burn",
      title: "Evidence 4: the error budget",
      description:
        "Failures are a separate signal: in the last 5 minutes 20 of 1,000 requests failed, and in the last hour 200 of 12,000.",
      systemState:
        "AVAILABILITY BURN: both windows burn above 14.4x, so this pages.",
      metrics: { short_burn_x: 20, long_burn_x: 16.7, threshold_x: 14.4 },
      explanation:
        "Monthly availability averaged the bad hour away. The burn rate shows it, and it is a different problem from the slow tail.",
    },
    {
      id: "gaps",
      title: "Evidence 5: what is missing",
      description:
        "A slow order's trace ends at the queue, and the load balancer logged timeouts that never reached the application's metrics.",
      systemState:
        "HYPOTHESES, NOT FINDINGS: 'the database stalled' is untested. The missing telemetry is itself a finding.",
      metrics: { traces_ending_at_queue: 1, lb_timeouts_missing_from_app_metrics: 12 },
      explanation:
        "Follow the trace across the queue, count requests at the boundary users see, and only then name a cause.",
    },
  ],
});
