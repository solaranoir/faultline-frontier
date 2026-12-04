import { SimulationSchema } from "../../schemas/simulation";

export const outboxAndReplaySafetySimulation = SimulationSchema.parse({
  id: "sim-outbox-and-replay-safety-01",
  title: "The Event That Never Left",
  description:
    "Follow one customer update through a dual write, a transactional outbox, a broker outage, a publisher crash, and a duplicate delivery.",
  category: "messaging",
  initialState:
    "Customer 1 changes their email. The billing and notification services learn about it only through a CustomerUpdated event.",
  learningObjective:
    "See where a database transaction stops protecting you, and which piece (outbox, publisher, or consumer) covers each failure.",
  steps: [
    {
      id: "dual-write",
      title: "Incident: Commit, then publish",
      description:
        "The handler commits the new email, then calls broker.publish(). The broker is restarting and the call raises ConnectionError.",
      systemState:
        "BROKEN: database has the new email; no event exists anywhere; downstream services still use the old address.",
      metrics: { db_committed: 1, events_sent: 0, events_pending: 0 },
      explanation:
        "The commit and the publish are two separate operations. Nothing remembers that the second one still needs to happen.",
    },
    {
      id: "outbox-write",
      title: "Repair: Write the event in the same transaction",
      description:
        "The handler now runs UPDATE customers and INSERT INTO outbox_events inside one transaction. The broker is still down.",
      systemState:
        "SAFE: the email change and the CustomerUpdated row committed together; the row has published_at = NULL.",
      metrics: { db_committed: 1, events_sent: 0, events_pending: 1 },
      explanation:
        "Either both rows exist or neither does. The event can no longer be lost between the commit and the publish.",
    },
    {
      id: "publisher-retry",
      title: "Broker recovers",
      description:
        "The publisher polls the outbox, sends the pending event, and marks it published.",
      systemState:
        "DELIVERED: CustomerUpdated reaches billing; the outbox has no pending rows.",
      metrics: { db_committed: 1, events_sent: 1, events_pending: 0 },
      explanation:
        "Publishing is retried from durable state, so a broker outage only delays delivery.",
    },
    {
      id: "crash-after-send",
      title: "Publisher crashes after send, before marking",
      description:
        "A second update produces evt_123. The broker accepts it, then the publisher process is killed before it runs UPDATE ... SET published_at. On restart it sends evt_123 again.",
      systemState:
        "DUPLICATE: billing receives evt_123 twice.",
      metrics: { events_sent: 3, unique_events: 2, deliveries_of_evt_123: 2 },
      explanation:
        "This is why an outbox gives at-least-once delivery. No ordering of send and mark avoids it; only the consumer can absorb it.",
    },
    {
      id: "idempotent-consumer",
      title: "Consumer deduplicates",
      description:
        "Billing inserts evt_123 into processed_events and applies the change in one transaction. The second delivery violates the primary key and the transaction rolls back.",
      systemState:
        "CORRECT: one billing change for evt_123; the duplicate is acknowledged and ignored.",
      metrics: { deliveries_of_evt_123: 2, effects_applied: 1 },
      explanation:
        "The outbox prevents lost events; the idempotent consumer prevents duplicate effects. You need both.",
    },
  ],
});
