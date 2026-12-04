import { CodingChallengeSchema } from "../../schemas";

export const greenDashboardChallenge = CodingChallengeSchema.parse({
  id: "challenge-green-dashboard",
  title: "The Proving Grounds: The Green Dashboard Incident",
  description: "Build the latency and error-budget analysis that shows what a green dashboard is hiding.",
  difficulty: "intermediate",
  language: "python",
  pythonVersion: "3.12",
  starterCode: "# Percentile convention for this challenge (the \"inclusive\" method, the same as\n# statistics.quantiles(..., method=\"inclusive\")): sort the values; for quantile q,\n# rank = (n - 1) * q; interpolate linearly between the values at floor(rank) and\n# ceil(rank). With one value, every percentile is that value.\n\n\ndef summarize(latencies_ms, threshold_ms: float = 200.0) -> dict:\n    \"\"\"Return {\"count\", \"mean\", \"p50\", \"p95\", \"p99\", \"max\", \"over_threshold_pct\"}.\n\n    over_threshold_pct is the percentage of values strictly greater than\n    threshold_ms (5 means 5%). Raise ValueError for an empty input or a negative\n    value. Do not modify the input.\n    \"\"\"\n    pass\n\n\ndef open_loop_latencies(service_times_ms, interval_ms: float) -> list[float]:\n    \"\"\"Latency of each request in an open-loop test against one worker.\n\n    Request i is sent at i * interval_ms, whether or not earlier requests have\n    finished. The worker handles one request at a time, in order, and request i\n    takes service_times_ms[i] once it starts. Its latency is the time from when\n    it was sent to when it finished, including any time spent waiting.\n    \"\"\"\n    pass\n\n\ndef burn_rate(total: int, failures: int, slo: float = 0.999) -> float:\n    \"\"\"How fast the error budget is being spent: observed failure rate divided by\n    the allowed failure rate (1 - slo). With no requests, return 0.0.\"\"\"\n    pass\n\n\ndef should_page(short_window, long_window, slo: float = 0.999, threshold: float = 14.4) -> bool:\n    \"\"\"Each window is (total, failures). Page only if the burn rate in BOTH windows\n    is at least threshold: the short window shows it is happening now, the long\n    window shows it is not a blip.\"\"\"\n    pass\n",
  instructions: "Implement four functions. summarize(latencies_ms, threshold_ms=200) returns count, mean, p50, p95, p99, max, and over_threshold_pct (the percentage strictly greater than the threshold), using the inclusive percentile convention described in the starter; with one value every percentile is that value; raise ValueError for empty input or negative values, and do not modify the input. Note that statistics.quantiles needs at least two values on Python 3.12. open_loop_latencies(service_times_ms, interval_ms) returns each request's latency when request i is sent at i * interval_ms to a single worker that serves requests in order, including time spent waiting. burn_rate(total, failures, slo=0.999) is the failure rate divided by (1 - slo), or 0.0 with no requests. should_page(short_window, long_window, slo=0.999, threshold=14.4) takes (total, failures) pairs and is True only if both burn rates are at least the threshold.",
  expectedFunction: "summarize",
  timeLimitSeconds: 10,
  memoryLimitMb: 128,
  tests: [
    { id: "brief", name: "The brief's dataset", description: "Mean 72 ms, p50 20, p95 101, p99 525, max 3,000, and 5% over 200 ms.", visibility: "public", testId: "green_dashboard_brief_dataset", points: 15 },
    { id: "edges", name: "Edge cases", description: "Empty and negative inputs raise; one value, all-fast data, exactly-at-threshold values, and tuples work; the input is not modified.", visibility: "public", testId: "green_dashboard_edge_cases", points: 15 },
    { id: "boundaries", name: "Percentile boundaries", description: "Two-value and 1-to-100 datasets interpolate correctly and match the inclusive convention.", visibility: "public", testId: "green_dashboard_percentile_boundaries", points: 15 },
    { id: "open-loop", name: "Open-loop latency", description: "Waiting time is included: a 2-second stall puts 180 of 300 requests over 200 ms, which a closed loop hides.", visibility: "public", testId: "green_dashboard_open_loop", points: 20 },
    { id: "burn", name: "Burn rate and paging", description: "200 failures in 10,000 is a 20x burn; paging needs both windows at or above the threshold.", visibility: "public", testId: "green_dashboard_burn_rate", points: 15 },
    { id: "randomized", name: "Randomized datasets", description: "Forty random datasets and service-time traces match a reference model, and 200,000 values are summarized quickly.", visibility: "hidden", testId: "green_dashboard_randomized", points: 20 },
  ],
  tags: ["observability", "percentiles", "slo", "load-testing", "statistics"],
});
