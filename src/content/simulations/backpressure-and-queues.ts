import { SimulationSchema } from "../../schemas/simulation";

/** Issue 322: The Spot Flood, reused from Accepting Work Isn't Finishing It and expanded. */
export const backpressureAndQueuesSimulation = SimulationSchema.parse({
  id: "sim-backpressure-and-queues",
  title: "The Spot Flood",
  description:
    "A radio-spot feed outruns its database writer: watch an unbounded queue grow, bound it, choose a response to a full queue, and shut the workers down without losing a spot.",
  category: "messaging",
  initialState:
    "The feed receives 1,000 spots/s; two database workers store 600/s between them. Spots wait in an in-memory queue.",
  learningObjective:
    "Calculate what a rate gap does to a queue, and protect the pipeline with a bounded queue, a deliberate full-queue policy, honest accounting and a clean shutdown.",
  steps: [
    {
      id: "unbounded-queue",
      title: "Incident: The queue that only grows",
      description:
        "Spots go into an unbounded queue. After 60 seconds the backlog is 24,000 spots, and a new spot waits 40 seconds to be stored.",
      systemState:
        "BROKEN: backlog 24,000 and growing by 400/s; memory climbing; nothing has failed yet.",
      metrics: {
        incoming_per_s: 1000,
        stored_per_s: 600,
        backlog: 24000,
        wait_seconds: 40,
      },
      explanation:
        "An unbounded queue postpones overload instead of handling it. The rate gap (1,000 − 600 = 400/s) grows any queue without limit.",
    },
    {
      id: "bounded-queue",
      title: "Repair: Bound the queue",
      description:
        "The queue is capped at 10. When it is full, the feed's producer waits in put() until a worker takes a spot.",
      systemState:
        "PROTECTED: queue depth never exceeds 10; intake slows to 600/s; no spot disappears silently.",
      metrics: { max_queue_depth: 10, intake_per_s: 600, lost_silently: 0 },
      explanation:
        "Backpressure pushes the limit back to the source, where it can be handled deliberately: slow down, reject, shed or scale.",
    },
    {
      id: "full-queue-policy",
      title: "Decision: Reject instead of waiting",
      description:
        "The public spot-submission API can't make its callers wait. On a full queue it uses put_nowait(), catches QueueFull, and returns 503 with Retry-After.",
      systemState:
        "SHEDDING: 400 submissions/s rejected explicitly and counted; accepted spots are stored within 20 ms.",
      metrics: {
        rejected_per_s: 400,
        rejections_counted: 1,
        p99_queue_wait_ms: 20,
      },
      explanation:
        "Block for sources that can wait; reject for callers that can't. Either way the limit is visible: a rejection or drop nobody counts is data loss.",
    },
    {
      id: "worker-failures",
      title: "Incident: A spot with no callsign",
      description:
        "One worker hits a malformed spot and raises. In the first version the worker dies and task_done() is never called, so join() waits forever at shutdown.",
      systemState:
        "FIXED: each worker catches Exception per spot, records it as failed, and calls task_done() in finally.",
      metrics: {
        failed_spots: 1,
        workers_alive: 2,
        unfinished_tasks_after_join: 0,
      },
      explanation:
        "task_done() means handled, not succeeded. Record failures separately, and keep one bad item from stopping a worker.",
    },
    {
      id: "clean-shutdown",
      title: "Shutdown: join, cancel, gather",
      description:
        "At the end of the feed, the pipeline awaits join() until every accepted spot is handled, cancels the idle workers and gathers them.",
      systemState:
        "DONE: every accepted spot stored or recorded as failed; no worker task left running.",
      metrics: { accepted: 36000, stored: 35994, failed: 6, leftover_tasks: 0 },
      explanation:
        "The order matters: join first so nothing accepted is abandoned, then cancel the workers parked in get(), then wait for them.",
    },
  ],
});
