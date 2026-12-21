import { SimulationSchema } from "../../schemas/simulation";

export const fracturedWatchSimulation = SimulationSchema.parse({
  id: "sim-fractured-watch",
  title: "One Round, Three Lookouts",
  description:
    "The night watch checks the API, database and broker in one TaskGroup. Compare a healthy round, a round where the broker is down, and a round where a lookout's code has a bug. An illustration with fixed timings, not running Python.",
  category: "concurrency",
  initialState: "lookouts: api, database, broker; each check takes up to 2 s; expected failures (ConnectionError, TimeoutError) become False inside each task",
  learningObjective:
    "Distinguish a healthy round, an unhealthy result and an unexpected exception, and see when a TaskGroup cancels siblings.",
  steps: [
    {
      id: "all-healthy",
      title: "Round 1: all healthy",
      description: "Three tasks start together in the group. Each returns True. The group exits when the last one finishes.",
      systemState: "api=True, database=True, broker=True; round took 2 s (the slowest check), not 6 s",
      metrics: { tasksRunning: 0, reportedHealthy: 3, reportedUnhealthy: 0, cancelled: 0 },
      explanation: "Concurrent tasks overlap their waiting, so the round lasts as long as its slowest check. Run one after another, the same checks would take the sum.",
    },
    {
      id: "broker-down",
      title: "Round 2: the broker refuses",
      description: "The broker check raises ConnectionError. Its task catches it and returns False. The other two finish normally.",
      systemState: "api=True, database=True, broker=False; no exception reached the group; nothing cancelled",
      metrics: { tasksRunning: 0, reportedHealthy: 2, reportedUnhealthy: 1, cancelled: 0 },
      explanation: "A down dependency is the answer the watch exists to give, an expected operational failure. Converting it inside the task keeps the healthy checks' answers in the report.",
    },
    {
      id: "bug-raised",
      title: "Round 3: a lookout's bug",
      description: "Half a second in, the database lookout raises KeyError from a typo in its own code. The exception escapes its task.",
      systemState: "database task: failed (KeyError); api and broker: still running; group begins cancelling",
      metrics: { tasksRunning: 2, reportedHealthy: 0, reportedUnhealthy: 0, cancelled: 0 },
      explanation: "This is an unexpected exception: the watch itself is broken. TaskGroup treats any exception that escapes a task this way and starts cancelling the siblings.",
    },
    {
      id: "siblings-cancelled",
      title: "Siblings are cancelled",
      description: "CancelledError is delivered to the api and broker tasks at their current await. Their finally blocks close their connections. The group waits for both to finish cancelling.",
      systemState: "api: cancelled; broker: cancelled; connections closed; no task left running",
      metrics: { tasksRunning: 0, reportedHealthy: 0, reportedUnhealthy: 0, cancelled: 2 },
      explanation: "Structured concurrency means no task outlives the group. A check that caught CancelledError and kept going would hold the group open here.",
    },
    {
      id: "exception-group",
      title: "The caller receives an ExceptionGroup",
      description: "The group raises ExceptionGroup([KeyError('replica')]). The caller's except* KeyError logs the defect and re-raises; no partial report is published.",
      systemState: "round result: ExceptionGroup with 1 KeyError; report not published; on-call sees the bug",
      metrics: { tasksRunning: 0, reportedHealthy: 0, reportedUnhealthy: 0, cancelled: 2 },
      explanation: "Even one failure arrives wrapped in a group, because several tasks could have failed at once. A report with one lookout's code broken can't be trusted, so surfacing the bug beats publishing half a report.",
    },
  ],
});
