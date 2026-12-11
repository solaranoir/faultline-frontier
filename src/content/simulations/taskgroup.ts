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
      explanation: "Both tasks run concurrently on one event loop: they interleave at awaits, never at the same instant.",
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
      title: "Group requests cancellation of Task B",
      description: "The group calls cancel() on B. B is suspended at an await, so the CancelledError is delivered there the next time the loop runs B.",
      systemState: "A=failed; B=cancelling",
      metrics: { running: 1, cancelled: 1, failed: 1 },
      explanation:
        "Cancellation is a request; it takes effect only at a cancellation point. Siblings are cancelled because the group's result can no longer be complete.",
    },
    {
      id: "b-cleanup",
      title: "Task B runs its finally block",
      description: "B's finally block runs and its connection close completes; then the CancelledError propagates and B finishes.",
      systemState: "A=failed; B=cancelled (cleaned up)",
      metrics: { running: 0, cancelled: 1, failed: 1 },
      explanation: "The group waits for B to finish, cleanup included, before leaving the async with block. Entering finally is not enough: the cleanup has to complete.",
    },
    {
      id: "exception-group",
      title: "Group raises ExceptionGroup",
      description: "The caller receives ExceptionGroup([ConnectionError]).",
      systemState: "TaskGroup exited; raised ExceptionGroup",
      metrics: { running: 0, cancelled: 1, failed: 1 },
      explanation:
        "Callers handle it with except* ConnectionError. B's cancellation is not reported as an error, and nothing B already did is rolled back.",
    },
  ],
});
