import type { LabDefinition, LabFaultDefinition } from "../../schemas/lab";

// Pilot 7.4 (ticket 90, P4-06-09): the Incident Drill. The model's
// assumptions are in docs/design/phase4-models.md ("Incident dependency").
// The cause is a concealed fault: the learner view hides it, and the
// mitigation scenario that would name it, until "Reveal the cause".

/** The hidden cause: 3% of ledger calls take 800 ms longer, for the whole run. */
const cause: LabFaultDefinition = {
  id: "incident-cause",
  type: "slow-tail",
  target: "ledger",
  atMs: 0,
  durationMs: null,
  params: { percent: 3, extraMs: 800 },
};

export const silentOutpostLab: LabDefinition = {
  id: "silent-outpost",
  lessonSlug: "green-dashboard",
  version: 1,
  title: "The Silent Outpost",
  summary:
    "The dashboard is green: the average request takes well under 100 ms. But a few users wait far longer, and the error budget is burning. Each request does some work in the API, then calls three dependencies in turn. Find out where the slow requests spend their time, then apply a fix that meets the objectives: 99% of requests good within 300 ms, and p99 at most 300 ms.",
  model: { id: "silent-outpost", version: 1 },
  seed: 4,
  durationMs: 60_000,
  initialControls: { requestRate: 50, inspect: "dashboard", mitigation: "none", mitigationTarget: "auth" },
  initialFaults: [cause],
  highlights: ["meanMs", "p99Ms", "burnRateLong"],
  goals: [
    { id: "p99-within-objective", description: "p99 at most 300 ms", metric: "p99Ms", comparison: "<=", value: 300 },
    { id: "objectives-met", description: "Objectives met since the fix", metric: "objectivesMet", comparison: ">=", value: 1 },
  ],
  assertions: [
    {
      kind: "performance",
      id: "p99-within-objective",
      description: "At the end, p99 over the last 10 s is at most 300 ms",
      metric: "p99Ms",
      comparison: "<=",
      value: 300,
      minEvents: 1_000,
      assumptions: [
        "Nearest-rank percentiles over requests finished in the last 10 s.",
        "Capacity is ample, so slow requests come only from a slow dependency.",
      ],
    },
    {
      kind: "performance",
      id: "objectives-met",
      description: "Every request since the fix: 99% good, and p99 at most 300 ms",
      metric: "objectivesMet",
      comparison: ">=",
      value: 1,
      minEvents: 1_000,
      assumptions: [
        "A request is good if it succeeded within 300 ms. A fallback answer is degraded, but counts as a success.",
        "The window starts when the fix last changed and runs to the end; with no fix there is nothing to judge.",
      ],
    },
  ],
  scenarios: [
    {
      id: "quiet-day",
      role: "baseline",
      label: "A quiet day",
      description: "No incident. Every dependency answers in its usual time, and p99 sits well inside the objective.",
      controls: { inspect: "traces" },
    },
    {
      id: "incident",
      role: "failure",
      label: "The incident",
      description: "The green-dashboard incident as it reached you: the average looks fine, the tail doesn't. Inspect the traces to find where the time goes.",
      controls: { inspect: "traces", mitigation: "none" },
      faults: [cause],
    },
    {
      id: "more-workers",
      role: "failure",
      label: "The incident, with more API workers",
      description: "The usual first move: add capacity. Capacity was never the problem, so the tail stays.",
      controls: { inspect: "traces", mitigation: "workers" },
      faults: [cause],
    },
    {
      id: "fallback-on-cause",
      role: "mitigation",
      label: "The incident, with a fallback on ledger",
      description: "A 100 ms timeout on ledger calls, answered from the fallback when it fires. Slow ledger calls become fast, degraded successes.",
      controls: { inspect: "traces", mitigation: "fallback", mitigationTarget: "ledger" },
      faults: [cause],
    },
  ],
  experiments: [
    "Run the lab as it opens. Compare the mean with p99, and watch the long-window burn rate.",
    "Switch what you inspect to the dashboard and request traces. The slowest recent request's spans show where its time went.",
    "Apply a fix while the run is going: more workers, or a timeout and fallback on the dependency you suspect. The objectives are judged on every request after the fix.",
    "When you've decided, reveal the cause and check your diagnosis.",
  ],
};
