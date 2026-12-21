import { SimulationSchema } from "../../schemas/simulation";

/** Issue 325: The 2-Second Request, kept from Out of Time and extended to deadlines only. */
export const requestDeadlinesSimulation = SimulationSchema.parse({
  id: "sim-request-deadlines",
  title: "The 2-Second Request",
  description:
    "Follow one GET /itinerary with a 2-second deadline through slow dependencies, a retry, a thread that won't stop, and a downstream service that ignores the budget it was sent.",
  category: "reliability",
  initialState:
    "GET /itinerary has a 2,000 ms deadline and calls Weather, Rail and Stage in sequence, each with a 1,000 ms timeout.",
  learningObjective:
    "See why per-call timeouts don't bound a request, how a shared deadline does, and which work a deadline can and can't stop.",
  steps: [
    {
      id: "timeouts-add-up",
      title: "Incident 1: Every timeout is reasonable, the request is not",
      description: "Weather takes 900 ms, Rail 950 ms and Stage 980 ms. None of them times out.",
      systemState: "BROKEN: response after 2,830 ms; the client gave up at 2,000 ms but the server kept working.",
      metrics: { deadline_ms: 2000, elapsed_ms: 2830, timeouts_fired: 0 },
      explanation:
        "Per-call timeouts protect each call, not the request. Compute one deadline when the request arrives and give each call the smaller of its timeout and the time left.",
    },
    {
      id: "deadline-propagated",
      title: "Repair: Spend one budget",
      description:
        "With a shared deadline, Stage receives only the 150 ms left in the budget and is cancelled when it runs out.",
      systemState: "FIXED: 504 Gateway Timeout at 2,000 ms; no retry is started because the budget is spent.",
      metrics: { deadline_ms: 2000, elapsed_ms: 2000, retries_after_deadline: 0 },
      explanation:
        "Stopping at the deadline frees capacity for requests someone is still waiting for. The deadline is measured on a monotonic clock, so a wall-clock adjustment can't stretch it.",
    },
    {
      id: "retry-budget",
      title: "Incident 2: Three retries that couldn't fit",
      description:
        "Rail refuses a connection at 1,900 ms. The retry policy allows three attempts, and the old code starts all of them.",
      systemState:
        "BROKEN: attempts at 1,900, 2,050 and 2,300 ms, all after the caller's 2,000 ms cutoff except the first.",
      metrics: { deadline_ms: 2000, attempts_started: 3, attempts_after_deadline: 2 },
      explanation:
        "The attempt count is a ceiling, not a promise. Check the remaining budget before every attempt and stop when it is gone; the repaired client makes one attempt and reports the timeout.",
    },
    {
      id: "thread-keeps-running",
      title: "Incident 3: The timeout fired, the work didn't stop",
      description:
        "The fare calculator runs in a worker thread through asyncio.to_thread(). The deadline cancels the request at 2,000 ms.",
      systemState:
        "OBSERVED: the caller got 504 at 2,000 ms, but the thread finished and wrote a fare record at 2,600 ms.",
      metrics: { timeout_at_ms: 2000, thread_finished_ms: 2600, late_writes: 1 },
      explanation:
        "Cancellation is delivered at the next await, and Python can't stop a running thread. A timeout ends the wait, not always the work, so late writes must be safe (for example, idempotent).",
    },
    {
      id: "header-ignored",
      title: "Incident 4: The budget nobody read",
      description:
        "The office sends Stage the header X-Request-Budget-Ms: 150. Stage's handler never reads it and works for 900 ms.",
      systemState:
        "BROKEN: Stage keeps its worker busy for 750 ms after the office gave up. FIXED: Stage sets its own timeout from the header and stops at 130 ms (150 ms minus a 20 ms margin).",
      metrics: { budget_sent_ms: 150, stage_work_before_ms: 900, stage_work_after_ms: 130 },
      explanation:
        "Deadline metadata is advisory. It only bounds downstream work when the receiver turns it into its own timeout. Send a duration, not an absolute time: the two machines' clocks disagree.",
    },
  ],
});
