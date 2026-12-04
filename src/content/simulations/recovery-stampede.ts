import { SimulationSchema } from "../../schemas/simulation";

export const recoveryStampedeSimulation = SimulationSchema.parse({
  id: "sim-recovery-stampede-01",
  title: "The Failure That Won't Stay Dead",
  description:
    "Watch an ionospheric data provider recover, get knocked over by its own backlog, and then recover properly behind a single-probe breaker.",
  category: "reliability",
  initialState:
    "Radio Atlas calls an ionospheric provider through a circuit breaker: 3 failures open it, the recovery timeout is 10 s. 20 requests are waiting when the timeout expires.",
  learningObjective:
    "See why recovery needs admission control, deadlines, and honest failure detection, not just a failure threshold.",
  steps: [
    {
      id: "open",
      title: "The breaker opens",
      description:
        "The provider fails three times in a row. The breaker opens and further requests fail fast without calling it.",
      systemState:
        "OPEN: callers get an immediate error; the provider gets no traffic while it restarts.",
      metrics: { consecutive_failures: 3, provider_calls_while_open: 0 },
      explanation:
        "Failing fast protects both the caller's resources and the recovering dependency.",
    },
    {
      id: "stampede",
      title: "The timeout expires: everyone probes",
      description:
        "The naive breaker switches to half-open and lets every waiting caller through. 20 requests hit a provider that came back seconds ago.",
      systemState:
        "RELAPSE: the provider's warm-up capacity is 2 requests; 20 arrive, it times out, and the breaker opens again.",
      metrics: { probes: 20, provider_capacity: 2, recovered: 0 },
      explanation:
        "The backlog of waiting requests is a workload of its own.",
    },
    {
      id: "single-probe",
      title: "One probe, nineteen rejections",
      description:
        "With admission control, the first caller claims the probe slot before awaiting anything. The other 19 are rejected immediately.",
      systemState:
        "RECOVERED: the single probe succeeds, the breaker closes, and traffic resumes with the provider healthy.",
      metrics: { probes: 1, rejected: 19, recovered: 1 },
      explanation:
        "Fail the others fast. Queueing them behind a lock would only replay the stampede one by one.",
    },
    {
      id: "budget",
      title: "A retry that cannot fit",
      description:
        "A request with an 800 ms deadline has spent 200 ms before calling the provider and 400 ms on an attempt that fails. A retry takes about 500 ms.",
      systemState:
        "DECLINED: with 200 ms left, the service returns a timeout instead of starting a retry it cannot finish.",
      metrics: { deadline_ms: 800, remaining_ms: 200, retry_needs_ms: 500, retries_started: 0 },
      explanation:
        "Retries must respect the caller's remaining budget, or they add load without producing answers.",
    },
    {
      id: "loop-lag",
      title: "Healthy CPU, frozen service",
      description:
        "During recovery a handler parses the provider's large backfill with a synchronous call. Heartbeats on the event loop wake 300 ms late; moved to to_thread, under 100 ms.",
      systemState:
        "UNBLOCKED: loop lag drops back to normal once the blocking call runs in a worker thread.",
      metrics: { loop_lag_blocking_ms: 300, loop_lag_threaded_ms: 50, cpu_pct: 35 },
      explanation:
        "An async service can stall without any resource looking exhausted. Measure loop lag.",
    },
  ],
});
