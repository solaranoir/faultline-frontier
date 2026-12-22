import { SimulationSchema } from "../../schemas/simulation";

/** The Echo That Arrived Twice: Replay-Safe Consumers (issue 329). Step idempotent-consumer comes from the original Atomicity Has Boundaries simulation. */
export const replaySafeConsumersSimulation = SimulationSchema.parse({
  id: "sim-replay-safe-consumers",
  title: "Echoes at the Weather Desk",
  description:
    "Follow the weather desk's consumer through a redelivery, a replay under a new id, a malformed event and a crash before acknowledgement.",
  category: "messaging",
  initialState:
    "The weather desk counts observations per station from ObservationReceived events. Station KX-7's tally is 0.",
  learningObjective:
    "See why a consumer needs both event identity and business identity, and why it must acknowledge only after committing.",
  steps: [
    {
      id: "idempotent-consumer",
      title: "Consumer deduplicates",
      description:
        "Event e1 for observation 1 arrives twice. The consumer inserts e1 into processed_events with ON CONFLICT DO NOTHING; the second insert changes no row.",
      systemState:
        "CORRECT: KX-7's tally is 1; the second delivery returned \"duplicate\".",
      metrics: { deliveries_of_e1: 2, effects_applied: 1 },
      explanation:
        "The outbox prevents lost events; the idempotent consumer prevents duplicate effects. You need both.",
    },
    {
      id: "new-event-id",
      title: "Incident: same observation, new event id",
      description:
        "An operator replays a backfill and observation 1 is published again as event e9. The consumer checks only event ids.",
      systemState:
        "BROKEN: e9 is new, so KX-7's tally goes to 2 for one observation.",
      metrics: { observations: 1, tally: 2 },
      explanation:
        "Event identity says whether this delivery was handled. It can't say whether this work was done.",
    },
    {
      id: "business-identity",
      title: "Repair: a key for the work itself",
      description:
        "The consumer also inserts observation_id into counted_observations with ON CONFLICT DO NOTHING. For e9 that changes no row, so it records e9 as already_counted.",
      systemState:
        "CORRECT: tally back to 1; e9 is recorded with its outcome, so its redelivery is a plain duplicate.",
      metrics: { observations: 1, tally: 1, markers: 2 },
      explanation:
        "Each identity gets its own unique key, and a written-down policy decides what a new event for finished work means.",
    },
    {
      id: "broad-catch",
      title: "Incident: an error mistaken for a duplicate",
      description:
        "Event e2 has a blank station name and fails a CHECK constraint. The old handler caught every IntegrityError and returned \"duplicate\".",
      systemState:
        "LOST: e2 was acknowledged and dropped; observation 2 is never counted.",
      metrics: { events_acknowledged: 1, observations_counted: 0 },
      explanation:
        "IntegrityError covers every constraint. Targeted ON CONFLICT checks let real errors raise, so the message isn't acknowledged.",
    },
    {
      id: "ack-after-commit",
      title: "Crash between commit and acknowledgement",
      description:
        "Event e3 is applied and committed, then the consumer is killed before acknowledging. The broker redelivers e3.",
      systemState:
        "SAFE: the redelivery finds e3's marker and returns \"duplicate\"; the tally is unchanged.",
      metrics: { deliveries_of_e3: 2, effects_applied: 1 },
      explanation:
        "Acknowledging after the commit makes every crash point safe: before the commit nothing was kept, after it the marker absorbs the repeat.",
    },
  ],
});
