import { SimulationSchema } from "../../schemas/simulation";

export const deadlinesAndConcurrencySimulation = SimulationSchema.parse({
  id: "sim-deadlines-and-concurrency-01",
  title: "The 2-Second Request",
  description:
    "Follow one API request with a 2-second deadline through slow dependencies, a lagging replica, and a burst of concurrent calls.",
  category: "reliability",
  initialState:
    "GET /itinerary has a 2,000 ms deadline and calls Weather, Rail, and Stage services in sequence, each with a 1,000 ms timeout.",
  learningObjective:
    "See why per-call timeouts do not bound a request, and how deadlines, bounded polling, and semaphores keep work within limits.",
  steps: [
    {
      id: "timeouts-add-up",
      title: "Incident 1: Every timeout is reasonable, the request is not",
      description:
        "Weather takes 900 ms, Rail 950 ms, and Stage 980 ms. None of them times out.",
      systemState:
        "BROKEN: response after 2,830 ms; the client gave up at 2,000 ms but the server kept working.",
      metrics: { deadline_ms: 2000, elapsed_ms: 2830, timeouts_fired: 0 },
      explanation:
        "Per-call timeouts protect each call, not the request. Share one deadline across calls with asyncio.timeout_at() so the remaining budget shrinks as work is done.",
    },
    {
      id: "deadline-propagated",
      title: "Repair: Propagate the remaining budget",
      description:
        "With a shared deadline, Stage receives only the 150 ms left in the budget and is cancelled when it runs out.",
      systemState:
        "FIXED: 504 Gateway Timeout at 2,000 ms; no retry is started because the budget is spent.",
      metrics: { deadline_ms: 2000, elapsed_ms: 2000, retries_after_deadline: 0 },
      explanation:
        "Stopping at the deadline frees resources for requests someone is still waiting for. Check the remaining budget before every retry.",
    },
    {
      id: "stale-replica",
      title: "Incident 2: The write that vanished",
      description:
        "POST /profile commits on the primary and returns 200. An immediate GET is routed to a replica that is 300 ms behind.",
      systemState:
        "OBSERVED: GET returns the old name; the replica catches up 300 ms later.",
      metrics: { replication_lag_ms: 300, stale_reads: 1 },
      explanation:
        "Successful persistence is not immediate visibility. Test against the documented guarantee: poll with a bounded timeout for eventual consistency, or read from the primary when read-your-writes is required.",
    },
    {
      id: "semaphore",
      title: "Incident 3: Ten callers, a database that handles three",
      description:
        "Ten tasks query the database at once. With asyncio.Semaphore(3), three run and seven wait for a slot.",
      systemState:
        "PROTECTED: at most 3 active queries; all 10 complete.",
      metrics: { scheduled: 10, max_active: 3, completed: 10 },
      explanation:
        "A semaphore caps concurrent work, not request rate. Pair it with a rate limiter when the dependency also limits requests per second.",
    },
    {
      id: "fault-injection",
      title: "Incident 4: Inject a Redis outage",
      description:
        "An integration test makes every Redis call raise ConnectionError, then restores Redis.",
      systemState:
        "DEGRADED: cache bypassed, responses served from PostgreSQL, pool not exhausted; recovers when Redis returns.",
      metrics: { redis_errors: 12, failed_requests: 0, recovered: 1 },
      explanation:
        "Deterministic fault injection lets you assert graceful degradation and recovery precisely before running chaos experiments in real infrastructure.",
    },
  ],
});
