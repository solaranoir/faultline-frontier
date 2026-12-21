import { SimulationSchema } from "../../schemas/simulation";

export const failureRecoverySimulation = SimulationSchema.parse({
  id: "sim-failure-recovery-01",
  title: "One Bad Night at Fort Ledger",
  description:
    "Five incidents from one night after a deploy. For each, identify the failure, the invariant or expected behaviour at stake, and the pattern from this sequence that handles it. An illustration of the incidents, not running Python.",
  category: "reliability",
  initialState: "deploy finished at 01:00; coordinator: protocol + check_with_retry (3 attempts) + TaskGroup; quartermaster stock=10; depot stock=20",
  learningObjective:
    "Tell apart dependency availability, shared-state correctness and message-processing correctness, and see which layer of the recovery coordinator handles each availability failure.",
  steps: [
    {
      id: "relay-blip",
      title: "01:02 The broker blips",
      description: "The coordinator's round starts. The broker refuses the first call and times out on the second; the third answers healthy. The API and database answered at once.",
      systemState: "report: api=True, database=True, broker=True; broker waited 0.1 s + 0.2 s; round took 0.3 s",
      metrics: { incidentsHandled: 1, falseAlarms: 0, lostUpdates: 0, duplicateEffects: 0 },
      explanation: "Availability, handled by bounded retries inside each task (The Silent Relay). The other checks didn't wait for the broker's retries, because each dependency retries in its own task.",
    },
    {
      id: "checker-bug",
      title: "01:15 A checker has a bug",
      description: "A new database checker raises KeyError on a missing config key, while the broker check is in a backoff wait.",
      systemState: "KeyError escapes its task; TaskGroup cancels the broker check during its backoff sleep; caller receives ExceptionGroup; deploy halted",
      metrics: { incidentsHandled: 2, falseAlarms: 0, lostUpdates: 0, duplicateEffects: 0 },
      explanation: "A bug isn't a retryable failure, so it passes through check_with_retry, and the TaskGroup stops the round (The Fractured Watch). The sibling's backoff sleep is an await point, so cancellation reaches it at once.",
    },
    {
      id: "lost-update",
      title: "01:30 Two orders, one crate count",
      description: "With traffic back, two outposts order a crate at the same moment. The quartermaster's handler reads, decides and writes. Stock ends at 9 after two successful orders.",
      systemState: "coordinator report: all healthy; stock=9; invariant broken (10 - 2 should be 8)",
      metrics: { incidentsHandled: 2, falseAlarms: 0, lostUpdates: 1, duplicateEffects: 0 },
      explanation: "Shared-state correctness. Every dependency was healthy, and the coordinator was right to say so; it can't see a lost update. The fix is an atomic conditional update (The Missing Supply Crate).",
    },
    {
      id: "redelivery",
      title: "02:10 A shipment arrives twice",
      description: "A depot worker commits a shipment and is restarted before acknowledging it. The broker redelivers, and the handler adds the crates again.",
      systemState: "coordinator report: all healthy; depot stock=30 after one 5-crate shipment",
      metrics: { incidentsHandled: 2, falseAlarms: 0, lostUpdates: 1, duplicateEffects: 1 },
      explanation: "Message-processing correctness. The broker behaved exactly as at-least-once delivery promises. The fix is an idempotent handler that records the event id in the same transaction (The Shipment That Arrived Twice).",
    },
    {
      id: "cached-readiness",
      title: "03:00 The report that never changed",
      description: "Someone added @lru_cache to ready_for_traffic to speed up deploy steps. The broker goes down at 02:55; the coordinator keeps answering 'ready' from its cache.",
      systemState: "broker down; cached readiness=True; traffic routed to a broken broker",
      metrics: { incidentsHandled: 2, falseAlarms: 1, lostUpdates: 1, duplicateEffects: 1 },
      explanation: "A live observation was memoized, so it went stale (Yesterday's Weather Report). Readiness must be asked again every time. A green report proves availability at the moment it was produced, and nothing about correctness.",
    },
  ],
});
