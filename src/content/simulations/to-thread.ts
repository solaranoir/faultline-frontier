import { SimulationSchema } from "../../schemas/simulation";

export const toThreadSimulation = SimulationSchema.parse({
  id: "sim-to-thread",
  title: "Clearing the Trail",
  description:
    "A blocking legacy read runs in a worker thread while the event loop keeps serving requests.",
  category: "concurrency",
  initialState: "event_loop=idle; worker_threads=0 busy",
  learningObjective:
    "Show how to_thread keeps the event loop responsive, and what cancellation does and does not affect.",
  steps: [
    {
      id: "offload",
      title: "Legacy read moves to a worker thread",
      description: "handler() awaits asyncio.to_thread(legacy_read).",
      systemState: "event_loop=free; worker-1=legacy_read (blocking)",
      metrics: { heartbeatTicks: 0, requestsServed: 0, busyThreads: 1 },
      explanation: "The blocking call now occupies a thread, not the loop. Called directly, it would hold the loop for the full two seconds and nothing else could run.",
    },
    {
      id: "heartbeat",
      title: "Heartbeat keeps ticking",
      description: "A 100 ms heartbeat coroutine runs while the read is in progress.",
      systemState: "event_loop=heartbeat; worker-1=blocking",
      metrics: { heartbeatTicks: 5, requestsServed: 0, busyThreads: 1 },
      explanation: "Proof that the loop is still scheduling coroutines.",
    },
    {
      id: "other-requests",
      title: "Other requests make progress",
      description: "Two unrelated requests are handled during the read.",
      systemState: "event_loop=serving; worker-1=blocking",
      metrics: { heartbeatTicks: 10, requestsServed: 2, busyThreads: 1 },
      explanation: "Without to_thread, these requests would have waited the full two seconds. If every worker were busy, new to_thread calls would wait in a queue with no limit, getting slower rather than failing.",
    },
    {
      id: "cancel-awaiter",
      title: "The awaiting handler is cancelled",
      description: "The client disconnects; handler() receives CancelledError.",
      systemState: "handler=cancelled; worker-1=STILL RUNNING",
      metrics: { heartbeatTicks: 12, requestsServed: 2, busyThreads: 1 },
      explanation:
        "Cancellation stops the await, not synchronous code already running in a thread. Had the read still been queued, cancelling would have removed it before it started.",
    },
    {
      id: "thread-finishes",
      title: "Thread finishes anyway",
      description: "legacy_read returns \"ready\"; the result has no one to receive it.",
      systemState: "worker-1=idle; result discarded",
      metrics: { heartbeatTicks: 20, requestsServed: 2, busyThreads: 0 },
      explanation:
        "Any side effects the call performed still happened, after the caller stopped waiting. Design blocking work so finishing with nobody listening is safe.",
    },
  ],
});
