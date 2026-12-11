import { SimulationSchema } from "../../schemas/simulation";

// Follows the Field Manual's worked example: threshold 3, cooldown 30 s,
// a failed probe at t = 30 and a successful one at t = 60 (#288).
export const circuitBreakerSimulation = SimulationSchema.parse({
  id: "sim-circuit-breaker",
  title: "Circuit Breaker Recovery",
  description:
    "Follow one breaker through an outage of the propagation-model API: it opens, fails fast, survives a failed probe, and closes after a successful one.",
  category: "reliability",
  initialState: "CLOSED",
  learningObjective:
    "Explain how circuit breakers transition through closed, open, and half-open states, and why cooldown expiry alone does not close the breaker.",
  steps: [
    {
      id: "dependency-failure",
      title: "The dependency fails",
      description:
        "Three consecutive calls to the propagation model time out. The third reaches the threshold of 3, and the breaker opens at t = 0.",
      systemState: "OPEN",
      metrics: {
        consecutive_failures: 3,
        downstream_calls: 3,
        rejected_calls: 0,
      },
      explanation:
        "The breaker counts consecutive failures while closed; a success would have reset the count. At the threshold it stops calling the dependency.",
    },
    {
      id: "breaker-opens",
      title: "The open breaker fails fast",
      description:
        "From t = 0 to t = 30, 400 requests arrive. Every one is rejected in about a millisecond, without calling the dependency.",
      systemState: "OPEN",
      metrics: {
        downstream_calls: 3,
        rejected_calls: 400,
        rejection_latency_ms: 1,
      },
      explanation:
        "The downstream call count stays at 3: the callers keep their capacity, and the struggling dependency gets room to recover.",
    },
    {
      id: "recovery-probe",
      title: "A probe fails, and the breaker reopens",
      description:
        "At t = 30 the cooldown expires and the breaker moves to half-open. It admits one probe; the probe times out, so the breaker reopens and restarts the cooldown until t = 60.",
      systemState: "HALF-OPEN → OPEN",
      metrics: {
        probes: 1,
        downstream_calls: 4,
        next_probe_at_s: 60,
      },
      explanation:
        "Cooldown expiry did not prove recovery; only the probe could. Callers arriving while it was in flight were rejected, not queued.",
    },
    {
      id: "recovered",
      title: "The service recovers",
      description:
        "At t = 60 a new probe succeeds. The breaker closes, the failure count resets to 0, and normal traffic flows.",
      systemState: "CLOSED",
      metrics: {
        consecutive_failures: 0,
        probes: 2,
        downstream_calls: 5,
      },
      explanation:
        "Over the whole outage the dependency saw 5 calls: 3 that opened the breaker and 2 probes.",
    },
  ],
});
