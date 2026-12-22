import { SimulationSchema } from "../../schemas/simulation";

/** Both Sides of the Boundary: The Radio Observation Relay, the issue 329 lab. Same ids as the original module; its old steps and questions moved to the six new lessons. */
export const outboxAndReplaySafetySimulation = SimulationSchema.parse({
  id: "sim-outbox-and-replay-safety-01",
  title: "The Relay Under Fire",
  description:
    "Run the observation relay end to end while the broker, the publisher and the consumer each fail once, and check the business total.",
  category: "messaging",
  initialState:
    "The ledger office has recorded three observations for KX-7. The weather desk's tally for KX-7 is 0. Nothing is published yet.",
  learningObjective:
    "See the producer boundary, the gap and the consumer boundary each absorb a failure, and verify the result with an independent business total.",
  steps: [
    {
      id: "producer",
      title: "Producer boundary holds",
      description:
        "A fourth observation arrives with signal_db = True and is rejected before any transaction. Then the outbox insert for a fifth fails, injected.",
      systemState:
        "SAFE: neither left a row. Three observations and three pending events.",
      metrics: { observations: 3, events_pending: 3 },
      explanation:
        "Validate before writing, and keep the observation and its event in one transaction.",
    },
    {
      id: "outage",
      title: "The broker refuses the second send",
      description:
        "The relay sends e1, then the broker refuses e2.",
      systemState:
        "DELAYED: e1 is published; e2 and e3 wait in order.",
      metrics: { events_published: 1, events_pending: 2 },
      explanation:
        "Stop at the first failure, so later events never overtake earlier ones.",
    },
    {
      id: "crash",
      title: "The relay dies after the broker accepted e2",
      description:
        "On retry the broker accepts e2, and the relay is killed before marking it. The restarted relay sends e2 again, then e3.",
      systemState:
        "DUPLICATE: the broker holds e1, e2, e2, e3.",
      metrics: { messages: 4, unique_events: 3 },
      explanation:
        "The gap between send and mark is where at-least-once comes from. The same event id travels with both copies.",
    },
    {
      id: "consumer",
      title: "The consumer fails once, then absorbs repeats",
      description:
        "The tally write for e1 fails, injected, so e1 isn't acknowledged and is redelivered. Then e2 arrives twice.",
      systemState:
        "CORRECT: e1 applied on redelivery; the second e2 is a duplicate.",
      metrics: { deliveries: 5, effects_applied: 3 },
      explanation:
        "The consumer's transaction rolls back completely on failure, and its markers recognize repeats.",
    },
    {
      id: "invariant",
      title: "Check the business total",
      description:
        "Compare the weather desk's tally with the ledger office's observations, and replay e3 under a new event id for good measure.",
      systemState:
        "VERIFIED: KX-7 has 3 observations and a tally of 3; the replay is already_counted.",
      metrics: { observations: 3, tally: 3 },
      explanation:
        "The business effect is measured independently of the plumbing, so the test proves the outcome, not just the steps.",
    },
  ],
});
