import { SimulationSchema } from "../../schemas/simulation";

export const shipmentArrivedTwiceSimulation = SimulationSchema.parse({
  id: "sim-shipment-arrived-twice",
  title: "The Crash Before the Ack",
  description:
    "A worker commits shipment S-118 and crashes before acknowledging it. Watch the broker redeliver, first to a naive handler and then to an idempotent one. An illustration of the sequence, not running Python.",
  category: "messaging",
  initialState: "Sage Outpost stock=20 crates; queue: [S-118: +5 crates]; delivery: at-least-once (ack after processing)",
  learningObjective:
    "See why acknowledging after processing produces redeliveries, and how recording the event id in the same transaction as the effect makes a redelivery harmless.",
  steps: [
    {
      id: "commit",
      title: "The worker applies S-118",
      description: "The worker takes S-118 and commits stock = stock + 5.",
      systemState: "stock=25 (committed); S-118 not yet acknowledged; broker still holds it",
      metrics: { stock: 25, deliveries: 1, timesApplied: 1 },
      explanation: "The effect is durable. The broker doesn't know that yet: it learns only from the acknowledgment.",
    },
    {
      id: "crash",
      title: "Crash before the ack",
      description: "The worker process is killed (a deploy restarts it) before it sends the acknowledgment.",
      systemState: "stock=25; S-118 unacknowledged; worker restarting",
      metrics: { stock: 25, deliveries: 1, timesApplied: 1 },
      explanation: "This is the crash window between commit and acknowledgment. The broker can't distinguish 'processed but not acknowledged' from 'never processed'.",
    },
    {
      id: "naive-redelivery",
      title: "Redelivery to the naive handler",
      description: "The broker's timeout expires and it delivers S-118 again. The naive handler adds 5 crates again and acknowledges.",
      systemState: "stock=30; S-118 applied twice; 5 crates exist that never arrived",
      metrics: { stock: 30, deliveries: 2, timesApplied: 2 },
      explanation: "The broker did its job: at-least-once means at least once. The duplicate business effect is the handler's fault, because nothing recorded that S-118 had been applied.",
    },
    {
      id: "idempotent-redelivery",
      title: "Replay: redelivery to an idempotent handler",
      description: "Reset to stock=20. The handler now inserts S-118 into processed_events and updates the stock in one transaction. Same crash, same redelivery: inserting S-118 again finds the key taken.",
      systemState: "stock=25; processed_events={S-118}; second delivery: duplicate, nothing applied, acknowledged",
      metrics: { stock: 25, deliveries: 2, timesApplied: 1 },
      explanation: "The key and the effect committed together, so the redelivery sees the key and skips the effect. The invariant holds: each shipment id changes the stock once.",
    },
    {
      id: "failed-effect",
      title: "Replay: the effect fails",
      description: "A shipment of 500 crates would exceed the outpost's capacity, so the stock update fails inside the transaction.",
      systemState: "transaction rolled back: stock unchanged, processed_events has no S-119; message not acknowledged",
      metrics: { stock: 25, deliveries: 1, timesApplied: 0 },
      explanation: "Because the key was inserted in the same transaction, the rollback removes it too. A corrected or retried delivery isn't wrongly skipped as a duplicate.",
    },
  ],
});
