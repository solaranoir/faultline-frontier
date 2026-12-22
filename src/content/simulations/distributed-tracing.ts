import { SimulationSchema } from "../../schemas/simulation";

/** Issue 338: the Two Clerks, One Ledger simulation's tracing step, expanded. */
export const distributedTracingSimulation = SimulationSchema.parse({
  id: "sim-distributed-tracing",
  title: "Where Did 115 Milliseconds Go?",
  description:
    "Diagnose a slow POST /predict with logs, then with a trace, and watch the trace break when one hop drops the header, when context leaks between requests, and when sampling discards it.",
  category: "network",
  initialState:
    "POST /predict passes through the gateway, the propagation service and the Solar Data API, and stores its result in PostgreSQL. It now takes 115 ms instead of 40.",
  learningObjective:
    "See what a trace shows that correlated logs cannot, and how missing propagation, shared context and sampling produce incomplete traces.",
  steps: [
    {
      id: "logs-only",
      title: "Attempt 1: Search the logs",
      description:
        "The request's correlation ID finds four log lines, one per component, each saying the step succeeded. None records how long anything took or what it was waiting on.",
      systemState: "UNDIAGNOSED: every component reports success; the 115 ms is unexplained.",
      metrics: { log_lines: 4, durations_known: 0, parents_known: 0 },
      explanation:
        "A correlation ID joins a request's log lines, but has no structure: no spans, durations or parents.",
    },
    {
      id: "trace",
      title: "Attempt 2: Read the waterfall",
      description:
        "The trace shows the gateway span at 115 ms (12 ms self), the propagation service at 85 ms (25 ms self), the Solar Data API call inside it at 60 ms, and the PostgreSQL insert at 18 ms.",
      systemState: "DIAGNOSED: the Solar Data API call accounts for most of the propagation service's time.",
      metrics: { gateway_ms: 115, propagation_ms: 85, solar_api_ms: 60, postgres_ms: 18 },
      explanation:
        "Inclusive time shows what each span waited on, and exclusive time shows its own work. Here the leaf call dominates.",
    },
    {
      id: "dropped-header",
      title: "Incident: A proxy drops traceparent",
      description:
        "A new egress proxy in front of the Solar Data API forwards only an allow-list of headers, and traceparent isn't on it. The API's spans now start a new trace.",
      systemState:
        "BROKEN: the propagation span shows 60 ms of unexplained waiting; the API's span is an orphan in a separate trace.",
      metrics: { traces_per_request: 2, orphan_spans: 1, parent_links_lost: 1 },
      explanation:
        "Every hop must forward the context. One that doesn't splits the request into unrelated traces, and the waterfall goes silent where the time is spent.",
    },
    {
      id: "leaked-context",
      title: "Incident: Logs carry the wrong trace",
      description:
        "A refactor stores the current trace ID in a module-level variable. Under load, request A's log lines after an await carry request B's trace ID.",
      systemState: "FIXED: the trace ID moves into a ContextVar, set per request and reset in finally.",
      metrics: { concurrent_requests: 50, mislabelled_lines_before: 312, mislabelled_lines_after: 0 },
      explanation:
        "Concurrent requests on one event loop share module globals. A ContextVar gives each task its own value.",
    },
    {
      id: "sampling",
      title: "Question: Why is there no trace for the slowest request?",
      description:
        "Head sampling records 10% of traces, decided at the gateway. The one request a customer complained about wasn't sampled, so no service recorded spans for it.",
      systemState:
        "EXPLAINED: absence of a trace is not evidence; the team adds tail sampling that keeps slow and failed traces.",
      metrics: { head_sample_rate_pct: 10, slow_traces_kept_pct_after: 100 },
      explanation:
        "Sampling is deliberate loss. Head sampling is cheap but blind to outcome; tail sampling keeps interesting traces at the cost of buffering spans.",
    },
  ],
});
