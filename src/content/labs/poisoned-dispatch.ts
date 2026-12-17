import type { LabDefinition } from "../../schemas/lab";

// Pilot 7.4 (ticket 90, P4-06-11). The model's assumptions are in
// docs/design/phase4-models.md ("Poison queue").

/** The store is down from 10 s to 13 s: a transient failure on good messages. */
const storeDown = { id: "store-down", type: "outage", target: "store", atMs: 10_000, durationMs: 3_000, params: {} };

export const poisonedDispatchLab: LabDefinition = {
  id: "poisoned-dispatch",
  lessonSlug: "poison-messages-and-shedding",
  version: 1,
  title: "The Poisoned Dispatch",
  summary:
    "Twenty messages a second arrive on four ordered partitions, one worker each. A few are malformed and fail every time; once in a while the store is down and good messages fail too. A worker that keeps retrying a bad message holds up everything behind it. Give every message a controlled outcome without throwing away good ones.",
  model: { id: "poisoned-dispatch", version: 1 },
  seed: 9,
  durationMs: 30_000,
  initialControls: { policy: "naive", retryBudget: 3, partitions: 4, malformedPercent: 2, messageRate: 20, processMs: 50 },
  highlights: ["blockedPartitions", "validPending", "maxAttemptsOnPoison"],
  goals: [
    { id: "nothing-stuck", description: "No message waiting longer than 1 s at the end", metric: "oldestPendingAgeMs", comparison: "<=", value: 1_000 },
    { id: "no-good-quarantined", description: "No good message quarantined", metric: "quarantinedValid", comparison: "<=", value: 0 },
  ],
  assertions: [
    {
      kind: "safety",
      id: "poison-attempts-bounded",
      description: "No bad message is attempted more than 1 + 3 retries times",
      metric: "maxAttemptsOnPoison",
      comparison: "<=",
      value: 4,
      assumptions: [
        "The lab's retry budget is 3. Change it and this check still asks for 4.",
        "A malformed message fails every time; retrying never helps it.",
      ],
    },
    {
      kind: "safety",
      id: "no-good-quarantined",
      description: "A good message is never quarantined",
      metric: "quarantinedValid",
      comparison: "<=",
      value: 0,
      assumptions: ["A store outage is transient: a good message that fails during it would succeed later."],
    },
    {
      kind: "performance",
      id: "valid-messages-flow",
      description: "At the end, nothing has waited longer than 1 s",
      metric: "oldestPendingAgeMs",
      comparison: "<=",
      value: 1_000,
      minEvents: 1_000,
      assumptions: [
        "Judged at the end of the run: a blocked partition shows here as an ever-older message.",
        "Holds only with spare capacity; at 20 messages a second each worker is about a quarter busy.",
      ],
    },
  ],
  scenarios: [
    {
      id: "baseline",
      role: "baseline",
      label: "No bad messages",
      description: "Every message is well formed and the store stays up. Each worker keeps its partition moving.",
      controls: { malformedPercent: 0 },
    },
    {
      id: "naive",
      role: "failure",
      label: "Retry until it works",
      description: "One message in fifty is malformed. A worker retries it forever, and everything behind it on that partition waits.",
      controls: { policy: "naive" },
    },
    {
      id: "bounded-outage",
      role: "failure",
      label: "Retry a few times, store outage",
      description: "Bad messages are quarantined after three retries, which unblocks the partitions. But the store goes down for 3 s, and good messages that fail during it are quarantined too.",
      controls: { policy: "bounded" },
      faults: [storeDown],
    },
    {
      id: "classify",
      role: "mitigation",
      label: "Quarantine bad messages at once",
      description: "A malformed message is recognized and quarantined on its first attempt. Only transient failures are retried.",
      controls: { policy: "classify" },
    },
    {
      id: "classify-outage",
      role: "mitigation",
      label: "Quarantine bad messages, store outage",
      description: "The same store outage. Good messages that fail during it are a transient failure, so they're redelivered, never quarantined.",
      controls: { policy: "classify" },
      faults: [storeDown],
    },
  ],
  experiments: [
    "Load “Retry until it works” and run it. Watch the blocked partitions climb and the good messages pile up behind them.",
    "Load “Retry a few times, store outage”. The partitions flow again, but count the good messages in quarantine.",
    "Load “Quarantine bad messages, store outage”. Bad messages get one attempt; good ones ride out the outage.",
    "Try one partition at 25 messages a second, retrying a few times with 5 retries per message. A retry budget still costs capacity: do good messages keep up? Then switch to quarantining bad messages at once.",
  ],
};
