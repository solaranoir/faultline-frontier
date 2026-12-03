import { SimulationSchema } from "../../schemas/simulation";

export const contextVarsSimulation = SimulationSchema.parse({
  id: "sim-context-vars",
  title: "Two Riders, Two Trails",
  description:
    "Two concurrent requests set different trace IDs. Follow each through a worker thread and back.",
  category: "concurrency",
  initialState: "trace_id=- (default)",
  learningObjective:
    "Demonstrate per-task context isolation and safe reset with tokens.",
  steps: [
    {
      id: "a-sets",
      title: "Request A sets trace_id",
      description: "Task A calls trace_id.set(\"A-101\").",
      systemState: "task A: trace_id=A-101; task B: (not started)",
      metrics: { activeContexts: 1, leakedValues: 0 },
      explanation: "The value lives in task A's context only.",
    },
    {
      id: "b-sets",
      title: "Request B sets trace_id",
      description: "Task B calls trace_id.set(\"B-202\") concurrently.",
      systemState: "task A: A-101; task B: B-202",
      metrics: { activeContexts: 2, leakedValues: 0 },
      explanation: "Each task has its own context copy, so neither overwrites the other.",
    },
    {
      id: "a-thread",
      title: "A enters to_thread",
      description: "blocking_lookup() runs in a worker thread for request A.",
      systemState: "worker-1 sees trace_id=A-101",
      metrics: { activeContexts: 2, leakedValues: 0 },
      explanation: "to_thread copies the caller's context into the thread.",
    },
    {
      id: "b-thread",
      title: "B enters to_thread",
      description: "blocking_lookup() runs in another worker thread for request B.",
      systemState: "worker-2 sees trace_id=B-202",
      metrics: { activeContexts: 2, leakedValues: 0 },
      explanation: "Different threads, different copied contexts, correct IDs.",
    },
    {
      id: "reset",
      title: "Both reset their tokens",
      description: "Each handler's finally block calls trace_id.reset(token).",
      systemState: "trace_id=- (default) everywhere",
      metrics: { activeContexts: 0, leakedValues: 0 },
      explanation: "Resetting restores the prior value, so nothing leaks into later work.",
    },
  ],
});
