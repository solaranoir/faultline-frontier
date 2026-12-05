import { SimulationSchema } from "../../schemas/simulation";

export const cacheCreekSimulation = SimulationSchema.parse({
  id: "sim-cache-creek-01",
  title: "The Stampede at Cache Creek",
  description:
    "Follow one recovery, step by step: a hot cache key expires just as 200 waiting requests return, and each safeguard changes what reaches the database.",
  category: "reliability",
  initialState:
    "The solar-data provider has been down for two minutes. 200 requests are waiting to retry. The hot forecast key expires at the moment the provider recovers. The database pool has 3 connections with a 1 s acquisition timeout, and each query takes 100 ms.",
  learningObjective:
    "See how coalescing, a fetch cap, bounded pool waits, and admission control each bound a different resource, and what still goes wrong without each one.",
  steps: [
    {
      id: "herd",
      title: "Everyone retries at once",
      description:
        "With no safeguards, all 200 requests retry immediately and all miss the expired key.",
      systemState: "STAMPEDE: 200 database queries for one key; 197 wait for a connection.",
      metrics: { requests: 200, db_queries: 200, pool_in_use: 3, waiting_for_pool: 197 },
      explanation: "The pool, not the CPU, is the first thing to run out.",
    },
    {
      id: "pool-timeout",
      title: "Bounded pool waits",
      description:
        "Each waiting request gives up after the 1 s pool timeout instead of hanging.",
      systemState: "DEGRADED: most requests fail fast with a timeout; the API stays responsive.",
      metrics: { requests: 200, served: 30, pool_timeouts: 170, hung_requests: 0 },
      explanation: "A predictable timeout is a failure you can handle; an unbounded wait takes the whole API down.",
    },
    {
      id: "coalesce",
      title: "Coalesce the misses",
      description:
        "Request coalescing makes the first miss fetch the forecast while the other 199 await the same result.",
      systemState: "RECOVERED: one query, 200 responses.",
      metrics: { requests: 200, db_queries: 1, served: 200, pool_in_use: 1 },
      explanation: "Coalescing bounds the work per key, but not the number of different keys.",
    },
    {
      id: "many-keys",
      title: "Two hundred different cold keys",
      description:
        "Now the 200 requests ask for 200 different forecasts. Coalescing cannot help; a cap of 3 concurrent fetches can.",
      systemState: "CAPPED: never more than 3 fetches at once, so the pool never empties.",
      metrics: { distinct_keys: 200, peak_fetches: 3, pool_timeouts: 0 },
      explanation: "The fetch cap should be at most the pool size, so cache refills cannot starve other queries.",
    },
    {
      id: "shed",
      title: "Shed what you cannot serve",
      description:
        "Admission control accepts 50 requests in flight. The other 150 get an immediate 503 with Retry-After and jittered retries.",
      systemState: "STABLE: accepted requests finish; rejected ones return later, spread out.",
      metrics: { accepted: 50, rejected_503: 150, accepted_failed: 0, restarts_needed: 0 },
      explanation: "Rejecting fast and early protects the work already accepted.",
    },
  ],
});
