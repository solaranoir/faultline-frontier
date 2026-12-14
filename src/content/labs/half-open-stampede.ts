import type { LabDefinition } from "../../schemas/lab";

// Pilot 7.4 (ticket 90, P4-06-01). The model's assumptions are in
// docs/design/phase4-models.md ("Circuit breaker").

/** The dependency is down from 5 s to 12 s, then comes back cold. */
const outage = {
  id: "dependency-down",
  type: "outage",
  target: "dependency",
  atMs: 5_000,
  durationMs: 7_000,
  params: {},
};

export const halfOpenStampedeLab: LabDefinition = {
  id: "half-open-stampede",
  lessonSlug: "recovery-stampede",
  version: 1,
  title: "The Half-Open Stampede",
  summary:
    "Fifty callers a second reach a dependency through a circuit breaker. The dependency goes down, the breaker opens, and after the cooldown it lets calls through to test the water. The dependency comes back cold, able to take only a few calls at first. Get it back to full health without knocking it over again.",
  model: { id: "half-open-stampede", version: 1 },
  seed: 21,
  durationMs: 40_000,
  initialControls: {
    requestRate: 50,
    failureProbability: 1,
    failureThreshold: 5,
    cooldownMs: 2_000,
    halfOpen: "naive",
    probeLimit: 1,
    successesToClose: 5,
  },
  initialFaults: [outage],
  highlights: ["breakerState", "crashes", "successRate"],
  goals: [
    { id: "ends-closed", description: "The breaker ends closed", metric: "breakerState", comparison: "<=", value: 0 },
    { id: "no-crashes", description: "The dependency is never knocked over", metric: "crashes", comparison: "<=", value: 0 },
  ],
  assertions: [
    {
      kind: "safety",
      id: "probes-within-limit",
      description: "Never more than one recovery probe in flight",
      metric: "maxProbesInFlight",
      comparison: "<=",
      value: 1,
      assumptions: [
        "The lab's probe limit is 1. Raise the limit and this check still asks for 1.",
        "A naive half-open lets every caller through, so every half-open call is a probe.",
      ],
    },
    {
      kind: "safety",
      id: "closes-after-successes",
      description: "The breaker closes only after the configured successful probes",
      metric: "closedEarly",
      comparison: "<=",
      value: 0,
      assumptions: [
        "A late probe from an earlier half-open period never counts toward a later one.",
        "A failed probe reopens the breaker at once; the model's property test checks reopens equal failed probes.",
      ],
    },
    {
      kind: "safety",
      id: "no-crashes",
      description: "Recovery never knocks the dependency over",
      metric: "crashes",
      comparison: "<=",
      value: 0,
      assumptions: [
        "A call that finds the dependency at capacity knocks it over for 1.5 s, and it comes back cold.",
        "The outage itself is a fault, not a crash.",
      ],
    },
    {
      kind: "performance",
      id: "ends-closed",
      description: "The run ends with the breaker closed",
      metric: "breakerState",
      comparison: "<=",
      value: 0,
      minEvents: 1_000,
      assumptions: [
        "Judged on the run's last state: 0 is closed, 1 half-open, 2 open.",
        "A run that never opens the breaker also ends closed. The no-crashes check is what tells a clean recovery from a stampede.",
      ],
    },
  ],
  scenarios: [
    {
      id: "baseline",
      role: "baseline",
      label: "Healthy dependency",
      description: "No outage. The breaker stays closed and calls fail only by chance.",
      controls: { halfOpen: "bounded" },
    },
    {
      id: "naive-recovery",
      role: "failure",
      label: "Outage, naive half-open",
      description: "The dependency is down from 5 s to 12 s. After the cooldown every caller becomes a probe, and the flood knocks the cold dependency over again and again.",
      controls: { halfOpen: "naive" },
      faults: [outage],
    },
    {
      id: "closes-too-early",
      role: "failure",
      label: "Outage, close after one success",
      description: "One probe at a time, but one success closes the breaker. Full traffic returns to a dependency that is still cold, and the breaker flaps.",
      controls: { halfOpen: "bounded", probeLimit: 1, successesToClose: 1 },
      faults: [outage],
    },
    {
      id: "bounded-probes",
      role: "mitigation",
      label: "Outage, one probe at a time",
      description: "One probe at a time, and five successes before the breaker closes. The dependency warms up, and the breaker closes once.",
      controls: { halfOpen: "bounded", probeLimit: 1, successesToClose: 5 },
      faults: [outage],
    },
  ],
  experiments: [
    "Load “Outage, naive half-open” and run it. Watch the probes at once and the crashes after the cooldown: the breaker never closes.",
    "Load “Outage, one probe at a time”. The dependency warms up one success at a time, and the breaker closes once.",
    "Load “Outage, close after one success”. A single success lets the whole flood back in: count the closes and the crashes.",
    "From the bounded scenario, raise the probe limit to 5. Does recovery get faster, or does the cold dependency fall over?",
  ],
};
