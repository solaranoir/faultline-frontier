import type { LabDefinition } from "../../schemas/lab";

export const cacheCreekLab: LabDefinition = {
  id: "cache-creek-lab",
  lessonSlug: "cache-creek",
  title: "The Stampede at Cache Creek",
  summary:
    "An API answers 250 requests a second from a cache in front of an expensive database query. The database does its best work with 8 queries at once and slows down beyond that. At 10 seconds it goes down for 10 seconds, and the cache goes cold because nothing can refill it. Get through the recovery without failing anyone.",
  model: { id: "cache-creek", version: 1 },
  seed: 4,
  durationMs: 60_000,
  initialControls: {
    requestRate: 250,
    poolSize: 50,
    coalesce: "no",
    serveStale: "no",
    outageSeconds: 10,
  },
  highlights: ["successRate", "p99", "failedAfterRecovery"],
  goals: [
    {
      id: "no-failures-after-recovery",
      description: "No failed requests after the database comes back",
      metric: "failedAfterRecovery",
      comparison: "<=",
      value: 0,
    },
    {
      id: "p99-under-300",
      description: "p99 latency at or under 300 ms over the last 5 seconds",
      metric: "p99",
      comparison: "<=",
      value: 300,
    },
  ],
  experiments: [
    "Run the defaults. When the database returns at 20 seconds, every request misses the cold cache and queries it. Past 8 queries at once each query slows down, waits for a connection time out, and the breaker opens again.",
    "Raise the pool to 100 connections: more queries at once make every query slower, and recovery gets worse. Drop it to 10: the database is fast, but requests now time out waiting for a connection.",
    "Coalesce cache misses so that each key is fetched once while other requests wait for it. Failures drop sharply, but some requests still wait too long.",
    "Serve the stale value and refresh it once in the background. Nobody waits on the database, so the recovery is invisible to clients.",
    "Set the outage to 0 to see normal operation, then raise the traffic to see how close to capacity the outpost runs.",
  ],
};
