import { SimulationSchema } from "../../schemas/simulation";

/** Issue 338: a new simulation for the partial and exception chaining sections of Correct at the Boundary. */
export const configuredCallablesAndErrorsSimulation = SimulationSchema.parse({
  id: "sim-configured-callables-and-errors",
  title: "Three Wrappers and a Leaky 500",
  description:
    "Follow the forecast service from copy-pasted provider wrappers to configured adapters, and from leaked and swallowed errors to narrow translation that keeps its cause.",
  category: "reliability",
  initialState:
    "The forecast service calls three solar data providers, each through its own hand-written wrapper. Errors are handled differently in every handler.",
  learningObjective:
    "See how configured callables keep settings in one place, and how narrow, chained exception translation keeps both clients and investigators informed.",
  steps: [
    {
      id: "copy-paste",
      title: "Incident: Two timeouts missed",
      description:
        "Operations tightens provider timeouts from 5 s to 0.8 s. Three wrappers each hold their own copy of the timeout; one is updated, two are missed, and slow providers still hold requests for 5 s.",
      systemState: "BROKEN: 2 of 3 call sites still wait 5 s; p99 latency unchanged.",
      metrics: { wrappers: 3, updated: 1, p99_ms: 5200 },
      explanation:
        "Configuration copied into several functions drifts. Behavior should live in one function and settings in one place.",
    },
    {
      id: "partial",
      title: "Repair: One function, three configurations",
      description:
        "fetch_json(transport, base_url, path, *, timeout) replaces the wrappers. Each provider is a partial created at startup; one urgent call passes timeout=0.2 for itself.",
      systemState: "FIXED: one fetch function, three one-line configurations, all at 0.8 s.",
      metrics: { functions: 1, configurations: 3, p99_ms: 950 },
      explanation:
        "partial binds settings to behavior. Bound keywords can still be overridden for a single call.",
    },
    {
      id: "leak",
      title: "Incident: The database speaks to clients",
      description:
        "A 500 response body contains \"sqlite3.OperationalError: database is locked\" and a server file path, because the handler returned str(error) to the client.",
      systemState: "BROKEN: internal details in a public response; the client still can't tell what to do.",
      metrics: { internal_paths_exposed: 1, actionable_responses: 0 },
      explanation:
        "Exception messages are diagnostics for engineers. Clients need a status, a stable type and a request ID.",
    },
    {
      id: "swallowed",
      title: "Incident: Every failure is a provider failure",
      description:
        "Another handler wraps everything in except Exception and raises ProviderError(\"provider failed\") without from. A TypeError from a code bug is reported as a provider outage, the circuit breaker opens, and the cause is gone.",
      systemState: "BROKEN: breaker open on a bug; logs say only \"provider failed\".",
      metrics: { bugs_reported_as_outages: 14, causes_in_logs: 0, breaker_opens: 1 },
      explanation:
        "Translating too broadly misclassifies bugs, and translating without from discards the evidence.",
    },
    {
      id: "narrow",
      title: "Repair: Translate narrowly, keep the cause",
      description:
        "ConnectionError and TimeoutError become ProviderUnavailable from exc; JSON errors become ProviderResponseInvalid from exc; bugs and cancellations propagate. Responses carry a type and request ID; logger.exception records the chain.",
      systemState:
        "FIXED: the breaker counts only ProviderUnavailable; clients get 503 or 502 with a request ID; logs show both tracebacks.",
      metrics: { bugs_reported_as_outages: 0, causes_in_logs: 14, internal_paths_exposed: 0 },
      explanation:
        "Typed, chained errors give callers the kind of failure and investigators the reason.",
    },
  ],
});
