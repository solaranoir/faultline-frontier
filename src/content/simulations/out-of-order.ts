import { SimulationSchema } from "../../schemas/simulation";

export const outOfOrderSimulation = SimulationSchema.parse({
  id: "sim-out-of-order-01",
  title: "The Out-of-Order Outpost",
  description:
    "Deliver account A's events out of order, redeliver one after a crash, and slip in a malformed message, and watch what a naive consumer and a guarded one store.",
  category: "messaging",
  initialState:
    "Account A's events are v1 pending, v2 approved, and v3 active. A retry and two partitions deliver them as v3, v1, v2. Two consumers read the same stream: one applies in arrival order, one applies only newer versions and records message IDs.",
  learningObjective:
    "See why per-entity version guards, message IDs recorded with the change, and quarantine keep a projection correct whatever the arrival order.",
  steps: [
    {
      id: "v3",
      title: "v3 active arrives first",
      description: "Both consumers store A as v3 active.",
      systemState: "AGREE: naive A = v3 active; guarded A = v3 active.",
      metrics: { naive_version: 3, guarded_version: 3, guarded_stale: 0 },
      explanation: "The newest event happened to arrive first.",
    },
    {
      id: "v1-v2",
      title: "v1 and v2 arrive late",
      description: "The naive consumer overwrites A with v1, then v2. The guarded update refuses both, since neither is newer than v3.",
      systemState: "DIVERGED: naive A = v2 approved; guarded A = v3 active.",
      metrics: { naive_version: 2, guarded_version: 3, guarded_stale: 2 },
      explanation: "No error was raised. The naive projection is simply wrong.",
    },
    {
      id: "crash",
      title: "Crash after commit, before ack",
      description: "The guarded consumer commits a v4 suspended event with its message ID, then crashes. The broker redelivers it.",
      systemState: "RECOGNIZED: the message ID is already in processed; nothing changes.",
      metrics: { naive_version: 2, guarded_version: 4, redeliveries: 1, repeated_effects: 0 },
      explanation: "The ID and the change committed together, so the retry is recognized.",
    },
    {
      id: "poison",
      title: "A malformed message",
      description: "A message with a truncated JSON body arrives. It can never parse, so retrying it would block the partition.",
      systemState: "QUARANTINED: stored in dead_letters with its body and a reason; the stream moves on.",
      metrics: { guarded_version: 4, quarantined: 1, blocked_messages: 0 },
      explanation: "A transient database error, by contrast, propagates so the broker retries it.",
    },
    {
      id: "concurrent",
      title: "Eight consumers, shuffled deliveries",
      description: "Forty versions plus fifteen redeliveries are spread across eight threads in random order.",
      systemState: "CORRECT: A = v40; the change log only ever moves forward.",
      metrics: { deliveries: 55, applied_max: 40, duplicates: 15, backwards_writes: 0 },
      explanation: "The conditional update makes the check and the write one step, so no thread can slip between them.",
    },
  ],
});
