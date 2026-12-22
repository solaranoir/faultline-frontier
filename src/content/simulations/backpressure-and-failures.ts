import { SimulationSchema } from "../../schemas/simulation";

/**
 * Issue 322: rewritten for the Signal Processing Pipeline lab. The breaker
 * steps moved out (Circuit Breaker Recovery teaches them), the queue steps
 * to The Bottleneck Trail and the cancellation step to No Taking It Back.
 */
export const backpressureAndFailuresSimulation = SimulationSchema.parse({
  id: "sim-backpressure-and-failures-01",
  title: "Twenty Signals, Two Workers",
  description:
    "Run the relay's signal pipeline: twenty observations, a queue of five, two workers, corrupt observations, a dropped link and a clean shutdown.",
  category: "messaging",
  initialState:
    "An async generator yields 20 radio observations. The producer admits them to an asyncio.Queue(maxsize=5); two workers process them.",
  learningObjective:
    "Follow every observation through the pipeline's states, and check the invariants that prove nothing was lost, duplicated or left running.",
  steps: [
    {
      id: "admission",
      title: "Admission: The queue fills",
      description:
        "Both workers are busy on observations 0 and 1. Observations 2 to 6 fill the queue, and the producer holds observation 7 in put().",
      systemState:
        "BLOCKED: 8 read, 5 queued, 2 active, 1 held; the source is not read further.",
      metrics: { read: 8, queued: 5, active: 2, held: 1 },
      explanation:
        "read = held + queued + active + finished. With capacity 5 and 2 workers, at most 8 observations are read but not finished.",
    },
    {
      id: "processing-failures",
      title: "Processing: Corrupt observations",
      description:
        "Observations 3, 10 and 17 are corrupt. Their workers record them as failed, call task_done() and carry on.",
      systemState:
        "RUNNING: 3 failed, the rest succeeding; both workers alive.",
      metrics: { failed: 3, workers_alive: 2 },
      explanation:
        "An expected processing error is an outcome to record, not a reason to stop a worker.",
    },
    {
      id: "completion-order",
      title: "Observation: Out of order",
      description:
        "Observation 5 is slow, so 6 finishes first. The succeeded list reads 0, 1, 2, 4, 6, 5, ...",
      systemState:
        "CORRECT: outcomes recorded in completion order; compared as sorted lists.",
      metrics: { workers: 2, arrival_order_preserved: 0 },
      explanation:
        "Two workers finish in whatever order processing completes. Never compare outcomes in arrival order.",
    },
    {
      id: "source-interruption",
      title: "Interruption: The link drops after 7",
      description:
        "In a second run the source raises ConnectionError after 7 observations. The pipeline stops reading, finishes the 7 it accepted, stops the workers and re-raises.",
      systemState:
        "INCOMPLETE but exact: 7 accounted for; the caller sees the ConnectionError.",
      metrics: { accepted: 7, accounted_for: 7, leftover_tasks: 0 },
      explanation:
        "Finish what was accepted, then report the failure: the report stays exact and the caller knows the run was cut short.",
    },
    {
      id: "accounting",
      title: "Shutdown: Every observation, once",
      description:
        "The full run ends: join() returns, the workers are cancelled and gathered, and the source is closed.",
      systemState:
        "DONE: sorted(succeeded + failed) == list(range(20)); no id in both; no task left running.",
      metrics: {
        succeeded: 17,
        failed: 3,
        accounted_for: 20,
        leftover_tasks: 0,
      },
      explanation:
        "The accounting invariant from the original lab, plus the runtime ones: capacity never exceeded, workers cleaned up.",
    },
  ],
});
