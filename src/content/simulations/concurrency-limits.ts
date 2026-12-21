import { SimulationSchema } from "../../schemas/simulation";

/** Issue 325: Out of Time's semaphore step, expanded. */
export const concurrencyLimitsSimulation = SimulationSchema.parse({
  id: "sim-concurrency-limits",
  title: "Payday at the Assay Office",
  description:
    "Thirty prospectors arrive at once at an office whose database handles three queries at a time. Watch what an unlimited fan-out, a misplaced semaphore, a leaked permit and a well-placed limit each do.",
  category: "concurrency",
  initialState:
    "The assay database serves 3 queries at a time, each about 10 ms. Its connection pool gives up on a waiting query after 50 ms.",
  learningObjective:
    "See how a shared semaphore protects a dependency, why its permits must come back on every path, and why a concurrency limit is not a rate limit.",
  steps: [
    {
      id: "unbounded",
      title: "Incident 1: Thirty queries at once",
      description: "The handler starts one task per prospector with asyncio.gather(), and every task queries the database immediately.",
      systemState: "BROKEN: 30 queries in flight; 27 time out waiting for a connection although the database never failed.",
      metrics: { scheduled: 30, max_active: 30, pool_timeouts: 27 },
      explanation:
        "Starting async work is cheap; the dependency's capacity is not. Nothing in the code knew the database's limit.",
    },
    {
      id: "per-call-semaphore",
      title: "Incident 2: A semaphore that limits nothing",
      description: "A fix adds async with asyncio.Semaphore(3): inside the query function, so every call creates its own.",
      systemState: "STILL BROKEN: each call holds its own 3 permits; 30 queries still run at once.",
      metrics: { semaphores_created: 30, max_active: 30, pool_timeouts: 27 },
      explanation:
        "The limit belongs to the dependency. Create one semaphore for the assay database and share it with every caller.",
    },
    {
      id: "shared-semaphore",
      title: "Repair: One shared limit",
      description: "One Semaphore(3) for the database, shared by every task. Three query at a time; the rest wait their turn.",
      systemState: "PROTECTED: at most 3 active queries; all 30 complete in about 100 ms of queueing and querying.",
      metrics: { scheduled: 30, max_active: 3, completed: 30, pool_timeouts: 0 },
      explanation:
        "The queue is now in your service, where you can see and bound it, instead of in the database's connection pool.",
    },
    {
      id: "leaked-permit",
      title: "Incident 3: The permit that never came back",
      description:
        "A variant acquires the semaphore by hand and releases it after the query, but not when the query raises. Three malformed samples fail.",
      systemState: "BROKEN: 3 permits leaked; every later assay waits forever.",
      metrics: { permits: 3, permits_leaked: 3, completed_after: 0 },
      explanation:
        "Release in a finally, or use async with, which returns the permit after success, failure and cancellation alike.",
    },
    {
      id: "not-a-rate-limit",
      title: "Incident 4: Within the limit, over the quota",
      description:
        "The territorial registry allows 100 requests per minute. The office sends them through a Semaphore(3), and each takes 20 ms.",
      systemState: "BROKEN: about 150 requests per second reach the registry; it starts rejecting them.",
      metrics: { max_active: 3, latency_ms: 20, requests_per_second: 150, quota_per_minute: 100 },
      explanation:
        "Throughput is roughly concurrency divided by latency. A semaphore caps work in flight, not its rate: a quota needs a rate limiter such as a token bucket.",
    },
  ],
});
