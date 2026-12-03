import { SimulationSchema } from "../../schemas/simulation";

export const backpressureAndFailuresSimulation = SimulationSchema.parse({
  id: "sim-backpressure-and-failures-01",
  title: "The Spot Flood",
  description:
    "A radio-spot ingestion pipeline meets a failing model API, a producer that outruns its database writer, and a cancelled request.",
  category: "reliability",
  initialState:
    "Ingestion receives 1,000 spots/s; the database writer persists 600/s; the propagation-model API sits behind a circuit breaker (threshold 5, cool-down 30 s).",
  learningObjective:
    "Tell accepted work from finished work, and choose the right protection for each failure: breaker, bounded queue, or idempotent retry.",
  steps: [
    {
      id: "unbounded-queue",
      title: "Incident 1: The queue that only grows",
      description:
        "Spots go into an unbounded in-memory queue. After 60 seconds the backlog is about 24,000 spots, and memory keeps climbing.",
      systemState:
        "BROKEN: backlog 24,000 and growing by 400/s; the oldest spot is 40 seconds stale.",
      metrics: { incoming_per_s: 1000, persisted_per_s: 600, backlog: 24000 },
      explanation:
        "An unbounded queue postpones overload instead of handling it. Nothing has failed yet, which is exactly why it is dangerous.",
    },
    {
      id: "bounded-queue",
      title: "Repair: Bound the queue",
      description:
        "The queue is capped at 10. When it is full, the producer waits (or, for droppable data, rejects explicitly and counts the rejection).",
      systemState:
        "PROTECTED: queue depth never exceeds 10; intake slows to 600/s; no spot disappears silently.",
      metrics: { max_queue_depth: 10, lost_silently: 0 },
      explanation:
        "Backpressure pushes the limit back to the source, where it can be handled deliberately: slow down, shed, or scale.",
    },
    {
      id: "breaker-opens",
      title: "Incident 2: The model API goes down",
      description:
        "Five consecutive calls fail. The breaker opens, and the sixth request is rejected in microseconds without calling the API.",
      systemState:
        "OPEN: requests fail fast; worker threads are not tied up waiting on a dead dependency.",
      metrics: { consecutive_failures: 5, calls_while_open: 0 },
      explanation:
        "Failing fast keeps a broken dependency from consuming every worker and spreading the outage.",
    },
    {
      id: "half-open",
      title: "Recovery: One probe after 30 seconds",
      description:
        "After the cool-down the breaker goes half-open and lets a single trial request through. It succeeds, and the breaker closes.",
      systemState:
        "CLOSED: normal traffic resumes. Had the probe failed, the breaker would have reopened for another 30 seconds.",
      metrics: { probes: 1, state_closed: 1 },
      explanation:
        "Test this with a fake clock: advance 30 seconds instead of waiting. Limit half-open probes so recovery itself does not cause a stampede.",
    },
    {
      id: "cancel-not-rollback",
      title: "Incident 3: The client hangs up",
      description:
        "A client cancels a slow request after 2 seconds. The server's database transaction committed at 1.9 seconds.",
      systemState:
        "COMMITTED: the write stands even though the client saw a cancellation; its retry must be idempotent.",
      metrics: { client_timeout_ms: 2000, committed_at_ms: 1900 },
      explanation:
        "Cancellation stops the caller, not work that already finished elsewhere. Uncommitted work should roll back; committed work needs idempotency.",
    },
  ],
});
