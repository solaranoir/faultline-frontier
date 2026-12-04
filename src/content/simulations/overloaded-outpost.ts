import { SimulationSchema } from "../../schemas/simulation";

export const overloadedOutpostSimulation = SimulationSchema.parse({
  id: "sim-overloaded-outpost-01",
  title: "The Overloaded Outpost",
  description:
    "Raise the incoming rate step by step against a fixed outpost (a queue of 5, 2 workers, 100 ms per job) and watch queue depth, rejections, and tail latency.",
  category: "reliability",
  initialState:
    "Two workers each finish a job in 100 ms, so the outpost can complete 20 jobs a second. The queue holds 5 jobs; submissions that do not fit get 503 with Retry-After.",
  learningObjective:
    "See that past capacity, a bounded queue turns overload into fast rejections instead of unbounded latency, and why queue age matters more than processing time.",
  steps: [
    {
      id: "calm",
      title: "10 jobs a second",
      description: "Half of capacity. Jobs rarely wait for a worker.",
      systemState: "HEALTHY: the queue is almost always empty.",
      metrics: { incoming_per_s: 10, queue_depth: 0, active_workers: 1, rejected_per_s: 0, p99_ms: 110 },
      explanation: "Below capacity, latency is just the processing time.",
    },
    {
      id: "near",
      title: "19 jobs a second",
      description: "Close to capacity. Bursts now queue behind busy workers.",
      systemState: "BUSY: the queue fills and drains with every burst.",
      metrics: { incoming_per_s: 19, queue_depth: 3, active_workers: 2, rejected_per_s: 0, p99_ms: 350 },
      explanation: "Waiting time grows sharply as utilization approaches 100%, long before anything fails.",
    },
    {
      id: "over",
      title: "40 jobs a second",
      description: "Twice capacity. The queue stays full and half the submissions are rejected.",
      systemState: "SHEDDING: 20 jobs a second accepted and completed; 20 rejected with 503.",
      metrics: { incoming_per_s: 40, queue_depth: 5, active_workers: 2, rejected_per_s: 20, p99_ms: 400 },
      explanation: "Latency is capped by the queue size: at most 5 jobs ahead of you, 2 at a time, 100 ms each.",
    },
    {
      id: "unbounded",
      title: "40 jobs a second, unbounded queue",
      description: "The same load, but the queue has no limit. Nothing is rejected, and nothing is fast either.",
      systemState: "FALLING BEHIND: after 60 s, 1,200 jobs are waiting and the newest will wait a minute.",
      metrics: { incoming_per_s: 40, queue_depth: 1200, active_workers: 2, rejected_per_s: 0, queue_age_s: 60 },
      explanation: "Processing time per job is still 100 ms; only lag and queue age show the problem.",
    },
    {
      id: "slow-job",
      title: "A job that never finishes",
      description: "One job hangs on a dead dependency. With a 1 s per-job limit, it times out and the worker moves on.",
      systemState: "CONTAINED: the job is counted as timed out; throughput dips for one second.",
      metrics: { incoming_per_s: 10, timed_out: 1, active_workers: 2, rejected_per_s: 0, p99_ms: 1000 },
      explanation: "Without the time limit, two hung jobs would take both workers and stop the outpost.",
    },
  ],
});
