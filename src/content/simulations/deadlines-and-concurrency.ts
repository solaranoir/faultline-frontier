import { SimulationSchema } from "../../schemas/simulation";

/**
 * Rewritten in issue 325 for the Last Dispatch lab. "The 2-Second Request"
 * moved to Out of Time: Racing the Deadline; this keeps the original id.
 */
export const deadlinesAndConcurrencySimulation = SimulationSchema.parse({
  id: "sim-deadlines-and-concurrency-01",
  title: "One Evening at the Dispatch Desk",
  description:
    "Follow one travel brief through five services under a one-second deadline and a limit of two calls at a time, and watch each part of the client's contract do its job.",
  category: "reliability",
  initialState:
    "fetch_all calls Weather, Rail, Stage, Telegraph and Sheriff for request REQ-41, with a 1,000 ms deadline, a shared limit of 2, Telegraph's own timeout of 300 ms and a default of 1,000 ms.",
  learningObjective:
    "See how a shared deadline, a shared concurrency limit, per-dependency timeouts, partial results and request-scoped context combine in one client.",
  steps: [
    {
      id: "queue",
      title: "0 ms: Two run, three wait",
      description: "Weather and Rail take the two permits. Stage, Telegraph and Sheriff wait in the queue, and their wait counts against the deadline.",
      systemState: "RUNNING: 2 active, 3 queued; every call sees request_id REQ-41.",
      metrics: { active: 2, queued: 3, deadline_ms: 1000 },
      explanation:
        "One semaphore for the shared pool. The deadline was computed before any task started, so queueing time is spent from it.",
    },
    {
      id: "per-dependency-timeout",
      title: "Telegraph hangs: its own timeout fires",
      description: "Telegraph takes a permit at 180 ms and never answers. Its 300 ms timeout is smaller than the 820 ms left, so it is cancelled at 480 ms.",
      systemState: "PARTIAL: Telegraph timed out and released its permit; Weather, Rail and Stage answered.",
      metrics: { telegraph_timeout_ms: 300, cancelled_at_ms: 480, results: 3, timed_out: 1 },
      explanation: "Each call runs for the smaller of its own timeout and the time left. A slow dependency costs its own budget, not the whole brief.",
    },
    {
      id: "failure-reported",
      title: "Sheriff refuses: a failure, not a crash",
      description: "Sheriff's notices raise ConnectionError at 520 ms.",
      systemState: "PARTIAL: Sheriff is reported in failed; the brief carries on.",
      metrics: { results: 3, timed_out: 1, failed: 1 },
      explanation: "Dependency failures are reported so the caller knows what is missing and why. Only bugs are raised.",
    },
    {
      id: "deadline-covers-queue",
      title: "A slow night: the queue outlives the deadline",
      description:
        "On another night Weather and Rail both hang until their 1,000 ms default. When their permits free up, the deadline has passed.",
      systemState: "TIMED OUT: Weather and Rail cancelled at 1,000 ms; Stage, Telegraph and Sheriff never called.",
      metrics: { elapsed_ms: 1000, timed_out: 5, calls_after_deadline: 0 },
      explanation: "A service whose turn comes after the deadline isn't called. Nobody is waiting for its answer.",
    },
    {
      id: "bug-cancels",
      title: "A bug: everything stops, loudly",
      description: "Stage returns a payload that makes the parser raise ValueError while Rail is still waiting on its reply.",
      systemState: "RAISED: ValueError reaches the caller inside an ExceptionGroup; Rail is cancelled; request_id is restored.",
      metrics: { cancelled_siblings: 1, partial_report_returned: 0 },
      explanation:
        "A bug is not a missing section. The TaskGroup cancels the remaining calls and raises, and the finally restores the caller's context.",
    },
  ],
});
