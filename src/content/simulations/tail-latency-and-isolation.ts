import { SimulationSchema } from "../../schemas/simulation";

export const tailLatencyAndIsolationSimulation = SimulationSchema.parse({
  id: "sim-tail-latency-and-isolation-01",
  title: "One Slow Replica, One Silent Worker",
  description:
    "Watch a slow replica inflate p99, a hedge rescue it, an expensive endpoint starve a cheap one, and a heartbeat go missing.",
  category: "network",
  initialState:
    "Radio Atlas reads observations from two replicas. /predictions and /observations share one pool of 10 workers. Ingestion workers heartbeat every 5 s.",
  learningObjective:
    "Separate slow from failed: hedge the tail, isolate resource pools, and treat silence as suspicion.",
  steps: [
    {
      id: "tail",
      title: "p99 climbs, the average does not",
      description:
        "Replica 1 starts a compaction. 3% of reads take 1.2 s; the rest still take 40 ms.",
      systemState:
        "TAIL: average latency 75 ms looks fine; p99 is 1,200 ms and users notice.",
      metrics: { avg_ms: 75, p99_ms: 1200, slow_pct: 3 },
      explanation:
        "Averages hide the tail. Look at percentiles per dependency.",
    },
    {
      id: "hedge",
      title: "Hedge after 200 ms",
      description:
        "Reads that have not answered in 200 ms are also sent to replica 2. The first success wins and the loser is cancelled.",
      systemState:
        "RESCUED: p99 drops to about 240 ms at the cost of 3% extra reads.",
      metrics: { p99_ms: 240, extra_requests_pct: 3, hedge_budget_pct: 5 },
      explanation:
        "Hedging trades a little extra work for a much shorter tail, within a budget.",
    },
    {
      id: "starved",
      title: "Predictions take every worker",
      description:
        "The propagation model slows to 5 s per call. Twenty prediction requests occupy all 10 shared workers.",
      systemState:
        "STARVED: a 10 ms observation query waits 5 s for a free worker.",
      metrics: { pool: 10, prediction_inflight: 10, observation_wait_ms: 5000 },
      explanation:
        "Nothing is broken in /observations, yet it is unavailable.",
    },
    {
      id: "bulkhead",
      title: "Separate pools",
      description:
        "Predictions get their own pool of 5, observations a pool of 10.",
      systemState:
        "ISOLATED: predictions queue among themselves; observations answer in 10 ms.",
      metrics: { prediction_pool: 5, observation_pool: 10, observation_wait_ms: 0 },
      explanation:
        "The bulkhead limits the blast radius of a slow dependency.",
    },
    {
      id: "heartbeat",
      title: "Worker 3 goes quiet",
      description:
        "No heartbeat from worker 3 for 16 s. It is in a long garbage-collection pause. Then a delayed heartbeat with an old sequence number arrives.",
      systemState:
        "SUSPECTED: the stale heartbeat is ignored; reassigning worker 3's partition requires a new lease and fencing token.",
      metrics: { silence_s: 16, suspect_after_s: 15, stale_heartbeats_ignored: 1 },
      explanation:
        "A failure detector gives evidence, not certainty. Exclusive ownership needs fencing.",
    },
  ],
});
