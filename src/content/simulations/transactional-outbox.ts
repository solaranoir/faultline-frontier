import { SimulationSchema } from "../../schemas/simulation";

/** The Dispatch That Never Left: Transactional Outboxes (issue 329). Steps dual-write to crash-after-send come from the original Atomicity Has Boundaries simulation. */
export const transactionalOutboxSimulation = SimulationSchema.parse({
  id: "sim-transactional-outbox",
  title: "The Event That Never Left",
  description:
    "Follow one observation through a dual write, a transactional outbox, a broker outage and a publisher crash after the broker accepted the event.",
  category: "messaging",
  initialState:
    "Observation 1 arrives at the ledger office. The weather desk and the atlas learn about it only through an ObservationReceived event.",
  learningObjective:
    "See where a database transaction stops protecting you, and what the outbox does and doesn't guarantee.",
  steps: [
    {
      id: "dual-write",
      title: "Incident: Commit, then publish",
      description:
        "The handler commits the observation, then calls broker.send(). The broker is restarting and the call raises ConnectionError.",
      systemState:
        "BROKEN: the database has the observation; no event exists anywhere; downstream services never hear of it.",
      metrics: { db_committed: 1, events_sent: 0, events_pending: 0 },
      explanation:
        "The commit and the publish are two separate operations. Nothing remembers that the second one still needs to happen.",
    },
    {
      id: "outbox-write",
      title: "Repair: Write the event in the same transaction",
      description:
        "The handler now runs INSERT INTO observations and INSERT INTO outbox inside one transaction, with an event id chosen once. The broker is still down.",
      systemState:
        "SAFE: the observation and the ObservationReceived row committed together; the row has published_at = NULL.",
      metrics: { db_committed: 1, events_sent: 0, events_pending: 1 },
      explanation:
        "Either both rows exist or neither does. The event can no longer be lost between the commit and the publish.",
    },
    {
      id: "publisher-retry",
      title: "Broker recovers",
      description:
        "The publisher reads pending rows in order, sends the event and then marks it published.",
      systemState:
        "DELIVERED: ObservationReceived reaches the weather desk; the outbox has no pending rows.",
      metrics: { db_committed: 1, events_sent: 1, events_pending: 0 },
      explanation:
        "Publishing is retried from durable state, so a broker outage only delays delivery.",
    },
    {
      id: "crash-after-send",
      title: "Publisher crashes after send, before marking",
      description:
        "A second observation produces event e2. The broker accepts it, then the publisher is killed before its UPDATE ... SET published_at commits. On restart it sends e2 again.",
      systemState:
        "DUPLICATE: the broker holds e2 twice, with the same event id.",
      metrics: { events_sent: 3, unique_events: 2, deliveries_of_e2: 2 },
      explanation:
        "This is why an outbox gives at-least-once publication. No ordering of send and mark avoids it; only the consumer can absorb it.",
    },
    {
      id: "mark-first",
      title: "The tempting fix: mark, then send",
      description:
        "Someone swaps the order: mark the row published, commit, then send. The broker refuses the next send.",
      systemState:
        "LOST: e3 is marked published but the broker never received it, and nothing will ever retry it.",
      metrics: { events_marked: 3, events_received: 2 },
      explanation:
        "Marking first turns duplicates into losses: at-most-once. Duplicates can be handled downstream; lost events can't.",
    },
  ],
});
