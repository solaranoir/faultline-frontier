import { SimulationSchema } from "../../schemas/simulation";

/** The Out-of-Order Outpost (issue 41), revised for issue 330. */
export const outOfOrderSimulation = SimulationSchema.parse({
  id: "sim-out-of-order-01",
  title: "The Out-of-Order Outpost",
  description:
    "Deliver account A's events out of order, redeliver one after a crash, and slip in a malformed message, and watch what a naive consumer and a guarded one store.",
  category: "messaging",
  initialState:
    "Account A's events are v1 pending, v2 approved, and v3 active. A retry and two partitions deliver them as v3, v1, v2. Two consumers read the same stream: one applies in arrival order; one applies only newer versions with a conditional write and records every message ID, stale ones included, in the same transaction.",
  learningObjective:
    "See why per-entity version guards, message IDs recorded with every outcome, and quarantine keep a projection correct whatever the arrival order.",
  steps: [
    {
      id: "v3",
      title: "v3 active arrives first",
      description:
        "Both consumers store A as v3 active.",
      systemState:
        "AGREE: naive A = v3 active; guarded A = v3 active.",
      metrics: { naive_version: 3, guarded_version: 3, guarded_stale: 0 },
      explanation:
        "The newest event happened to arrive first.",
    },
    {
      id: "v1-v2",
      title: "v1 and v2 arrive late",
      description:
        "The naive consumer overwrites A with v1, then v2. The guarded write refuses both, since neither is newer than v3, and records both message IDs as stale.",
      systemState:
        "DIVERGED: naive A = v2 approved; guarded A = v3 active.",
      metrics: { naive_version: 2, guarded_version: 3, guarded_stale: 2, processed_ids: 3 },
      explanation:
        "No error was raised. The naive projection is simply wrong. Recording the stale messages means a redelivery of either is recognized at once.",
    },
    {
      id: "crash",
      title: "Crash after commit, before ack",
      description:
        "The guarded consumer commits a v4 suspended event with its message ID, then crashes before acknowledging. The broker redelivers it to a restarted consumer.",
      systemState:
        "RECOGNIZED: the message ID is already in processed, in the database file; nothing changes.",
      metrics: { naive_version: 2, guarded_version: 4, redeliveries: 1, repeated_effects: 0 },
      explanation:
        "The ID and the change committed together, and they survive the restart. A known rollback would have removed both, and an uncertain commit is safe to retry either way.",
    },
    {
      id: "poison",
      title: "A malformed message",
      description:
        "A message with a truncated JSON body arrives. It can never parse, so retrying it would block the partition.",
      systemState:
        "QUARANTINED: stored in dead_letters with its original body and a reason, in the same transaction as its message ID; then acknowledged.",
      metrics: { guarded_version: 4, quarantined: 1, blocked_messages: 0 },
      explanation:
        "A transient database error, by contrast, propagates without an acknowledgement so the broker retries it. If the quarantine write itself fails, nothing is acknowledged.",
    },
    {
      id: "concurrent",
      title: "Eight consumers, shuffled deliveries",
      description:
        "Forty versions plus fifteen redeliveries are spread across eight threads in random order, each opening its own connection to the database file.",
      systemState:
        "CORRECT: A = v40; the change log only ever moves forward; 40 message IDs recorded once each.",
      metrics: { deliveries: 55, applied_max: 40, duplicates: 15, backwards_writes: 0 },
      explanation:
        "The conditional write makes the check and the write one step, so no thread can slip between them.",
    },
  ],
});
