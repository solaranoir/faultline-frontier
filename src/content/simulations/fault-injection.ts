import { SimulationSchema } from "../../schemas/simulation";

/** Issue 325: Out of Time's Redis fault-injection step, expanded into a full experiment. */
export const faultInjectionSimulation = SimulationSchema.parse({
  id: "sim-fault-injection",
  title: "The Night the Cache Went Dark",
  description:
    "Run one fault experiment on the lookout service: the untested outage, a hypothesis and baseline, an injected refusal, an injected hang, and the recovery check.",
  category: "reliability",
  initialState:
    "The lookout serves rider profiles from PostgreSQL (the source of truth) with Redis as a read-through cache. 95% of reads are cache hits.",
  learningObjective:
    "See how a deterministic fault experiment (hypothesis, baseline, fault, invariants, recovery) catches the failures an untested optional dependency causes.",
  steps: [
    {
      id: "untested-outage",
      title: "Incident: The optional cache that wasn't",
      description: "Redis restarts during a dust storm. Every request waits on a Redis connection that never answers.",
      systemState: "BROKEN: the worker pool fills; 100% of requests fail for 40 seconds although PostgreSQL is healthy.",
      metrics: { outage_seconds: 40, error_rate_percent: 100, postgres_healthy: 1 },
      explanation:
        "The cache was meant to be optional, but nobody had ever run the service without it. The design was never tested against the failure it was supposed to survive.",
    },
    {
      id: "baseline",
      title: "Experiment: Hypothesis and baseline",
      description:
        "Hypothesis: with Redis down, profile reads still succeed from PostgreSQL within 100 ms. Baseline, with no fault: a repeated read is a cache hit and costs no database read.",
      systemState: "BASELINE: 2 reads, 1 database read, 1 cache hit, 0 degraded.",
      metrics: { reads: 2, db_reads: 1, cache_hits: 1, degraded: 0 },
      explanation:
        "Without a baseline, a degraded result has nothing to be compared with. Write the invariants down too: never invent a profile, never wait past the cache timeout.",
    },
    {
      id: "inject-refusal",
      title: "Fault 1: Redis refuses connections",
      description: "A fake Redis is scripted to raise ConnectionError on every call. The same failure happens on every run.",
      systemState: "DEGRADED as designed: every read served from PostgreSQL; degraded counter rises; no errors.",
      metrics: { reads: 12, db_reads: 12, degraded: 12, failed_requests: 0 },
      explanation:
        "Deterministic fault injection makes the experiment repeatable: a failing assertion means the code changed, not that the outage happened differently this time.",
    },
    {
      id: "inject-hang",
      title: "Fault 2: Redis accepts and never answers",
      description:
        "The fake is scripted to hang. Without a cache timeout, the first request never finishes; with a 50 ms timeout, it falls through to PostgreSQL.",
      systemState: "FIXED with a timeout: each degraded read costs at most 50 ms extra; the pool never fills.",
      metrics: { cache_timeout_ms: 50, slowest_read_ms: 62, pool_exhausted: 0 },
      explanation:
        "A degradation policy that only catches exceptions does nothing for a hang. Bound every call to an optional dependency.",
    },
    {
      id: "recovery",
      title: "Recovery: Back to the baseline",
      description: "The fault is removed. The next read refills the cache, and the one after is a hit again.",
      systemState: "RECOVERED: cache hits resume; degraded stops rising; no restart needed.",
      metrics: { db_reads_after_heal: 1, cache_hits_after_heal: 1, degraded_after_heal: 0 },
      explanation:
        "Check recovery explicitly. A client that never reconnects, or a cache that is never refilled, only shows up after the fault is gone.",
    },
  ],
});
