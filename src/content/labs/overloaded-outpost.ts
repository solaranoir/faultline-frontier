import type { LabDefinition } from "../../schemas/lab";

export const overloadedOutpostLab: LabDefinition = {
  id: "overloaded-outpost-lab",
  lessonSlug: "overloaded-outpost",
  title: "The Overloaded Outpost Lab",
  summary:
    "Drive traffic at a worker pool behind a bounded queue. Each worker takes about 200 ms per request, and clients give up after 1 second. Find a configuration that keeps answers fast when the outpost is overloaded.",
  model: { id: "overloaded-outpost", version: 1 },
  seed: 40,
  durationMs: 40_000,
  initialControls: {
    requestRate: 40,
    workers: 6,
    queueCapacity: 200,
    retryPolicy: "immediate",
    dropExpired: "no",
  },
  highlights: ["queueDepth", "p99", "successRate"],
  goals: [
    {
      id: "p99-under-500",
      description: "p99 latency at or under 500 ms over the last 10 seconds",
      metric: "p99",
      comparison: "<=",
      value: 500,
    },
    {
      id: "success-90",
      description: "At least 90% of finished requests succeed",
      metric: "successRate",
      comparison: ">=",
      value: 90,
    },
  ],
  experiments: [
    "Run the defaults. Six workers at about 5 requests per second each can serve about 30 req/s, but 40 arrive. Watch the queue fill and latency climb past the 1-second client timeout.",
    "Shrink the queue to 10. Fast rejections replace slow timeouts. What happens to p99?",
    "With the big queue, turn on skipping work that cannot finish in time, then switch retries to exponential backoff with jitter. Compare wasted work and retries.",
    "Pause partway through, add workers, and watch the queue drain.",
  ],
};
