import { SimulationSchema } from "../../schemas/simulation";

export const taskGroupSimulation = SimulationSchema.parse({
  id: "sim-taskgroup",
  title: "The Posse Breaks Ranks",
  description:
    "One task in a TaskGroup fails. Watch the group cancel, clean up, and report.",
  category: "concurrency",
  initialState: "TaskGroup entered; children=0",
  learningObjective:
    "Trace how TaskGroup propagates a child failure into sibling cancellation and an ExceptionGroup.",
  steps: [
    {
      id: "start-a",
      title: "Task A starts",
      description: "fetch_forecast() is created inside the group.",
      systemState: "A=running",
      metrics: { running: 1, cancelled: 0, failed: 0 },
      explanation: "create_task schedules the coroutine; the group now owns it.",
    },
    {
      id: "start-b",
      title: "Task B starts",
      description: "fetch_telemetry() is created and begins awaiting readings.",
      systemState: "A=running; B=running",
      metrics: { running: 2, cancelled: 0, failed: 0 },
      explanation: "Both tasks run concurrently on the same event loop.",
    },
    {
      id: "a-fails",
      title: "Task A raises ConnectionError",
      description: "The forecast provider refuses the connection.",
      systemState: "A=failed (ConnectionError); B=running",
      metrics: { running: 1, cancelled: 0, failed: 1 },
      explanation: "The group notices the failure as soon as A finishes.",
    },
    {
      id: "cancel-b",
      title: "Group cancels Task B",
      description: "CancelledError is thrown into B at its current await.",
      systemState: "A=failed; B=cancelling",
      metrics: { running: 1, cancelled: 1, failed: 1 },
      explanation:
        "Siblings are cancelled because the group's result can no longer be complete.",
    },
    {
      id: "b-cleanup",
      title: "Task B runs its finally block",
      description: "B closes its connection, then the CancelledError propagates.",
      systemState: "A=failed; B=cancelled (cleaned up)",
      metrics: { running: 0, cancelled: 1, failed: 1 },
      explanation: "The group waits for this cleanup before exiting the async with block.",
    },
    {
      id: "exception-group",
      title: "Group raises ExceptionGroup",
      description: "The caller receives ExceptionGroup([ConnectionError]).",
      systemState: "TaskGroup exited; raised ExceptionGroup",
      metrics: { running: 0, cancelled: 1, failed: 1 },
      explanation:
        "Callers handle it with except* ConnectionError. B's cancellation is not reported as an error.",
    },
  ],
});
