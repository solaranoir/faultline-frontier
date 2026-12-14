import type { LabDefinition, LabFaultDefinition } from "../../schemas/lab";

// Pilot 7.4 (ticket 90, P4-06-07). The model's assumptions are in
// docs/design/phase4-models.md ("Retry capacity").

/** A brownout from 3 s, then a 1 s outage at 5 s: every client sees it at once. */
const brownout: LabFaultDefinition[] = [
  { id: "brownout", type: "latency", target: "service", atMs: 3_000, durationMs: 2_000, params: { extraMs: 400 } },
  { id: "outage", type: "outage", target: "service", atMs: 5_000, durationMs: 1_000, params: {} },
];

export const retryStampedeLab: LabDefinition = {
  id: "retry-stampede",
  lessonSlug: "retries-and-shutdown",
  version: 1,
  title: "The Retry Stampede",
  summary:
    "Eighty requests a second reach a service with ten workers and a bounded queue. The service browns out, then goes down for a second, and every client retries what failed. Retries are extra load on a service that is already struggling. Keep each request's attempts bounded and the retry wave small.",
  model: { id: "retry-stampede", version: 1 },
  seed: 9,
  durationMs: 20_000,
  initialControls: {
    policy: "immediate",
    retryLimit: 3,
    requestRate: 80,
    workers: 10,
    serviceMs: 100,
    queueLimit: 50,
    timeoutMs: 1_000,
  },
  initialFaults: brownout,
  highlights: ["peakLoad", "amplification", "gaveUp"],
  goals: [
    { id: "small-peak", description: "Peak load at most 60 attempts per 100 ms", metric: "peakLoad", comparison: "<=", value: 60 },
    { id: "bounded-attempts", description: "No request makes more than 4 attempts", metric: "maxAttemptsPerRequest", comparison: "<=", value: 4 },
  ],
  assertions: [
    {
      kind: "safety",
      id: "attempts-bounded",
      description: "No request makes more than 1 + 3 retries attempts",
      metric: "maxAttemptsPerRequest",
      comparison: "<=",
      value: 4,
      assumptions: [
        "The lab's retry limit is 3. Change it and this check still asks for 4.",
        "Clients retry timeouts, rejections and errors alike, within the same limit.",
      ],
    },
    {
      kind: "performance",
      id: "peak-load",
      description: "The busiest 100 ms sees at most 60 attempts",
      metric: "peakLoad",
      comparison: "<=",
      value: 60,
      minEvents: 1_000,
      assumptions: [
        "Ten workers at 100 ms each serve about 10 attempts per 100 ms, and new requests alone bring about 8.",
        "60 is the lab's bound for a retry wave the queue can absorb; it needs model review before release.",
        "Judged on the whole run, so it compares policies under the same workload and faults.",
      ],
    },
  ],
  scenarios: [
    {
      id: "baseline",
      role: "baseline",
      label: "Healthy service",
      description: "No brownout. Almost nothing fails, so almost nothing is retried.",
      controls: { policy: "immediate" },
    },
    {
      id: "immediate",
      role: "failure",
      label: "Brownout, retry at once",
      description: "The service slows from 3 s and is down from 5 s to 6 s. Every failed attempt is retried at once, so the retries land together, right as the service fails.",
      controls: { policy: "immediate" },
      faults: brownout,
    },
    {
      id: "jitter",
      role: "mitigation",
      label: "Brownout, backoff with jitter",
      description: "The same brownout. Each retry waits a random time up to an exponentially growing cap, so the retries spread out instead of arriving as one wave.",
      controls: { policy: "jitter" },
      faults: brownout,
    },
  ],
  experiments: [
    "Load “Brownout, retry at once” and run it. Find the peak in the readings: it lands at 5 s, when the outage starts.",
    "Load “Brownout, backoff with jitter”. The same workload and faults, and the peak is much lower.",
    "Try plain exponential backoff without jitter, and compare its peak and the time of the peak with jitter's. Every client waits the same 100 ms, 200 ms, 400 ms: do the retries stay in step?",
    "Set the retry limit to 0. Nothing is amplified, but every failure is final: compare how many requests give up.",
  ],
};
