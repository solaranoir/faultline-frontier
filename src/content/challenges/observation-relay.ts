import { CodingChallengeSchema } from "../../schemas";

/** The optional Proving Grounds for the Both Sides of the Boundary lab (issue 329): the radio observation relay, producer to consumer, under scheduled failures. */
export const observationRelayChallenge = CodingChallengeSchema.parse({
  "id": "challenge-observation-relay",
  "title": "Both Sides of the Boundary: The Observation Relay",
  "description": "Build the whole path: a validated, atomic producer write, a publisher that survives outages and crashes, and a consumer that counts each observation once.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import json\nimport math\nimport sqlite3\nimport uuid\n\n\nclass InvalidObservation(ValueError):\n    \"\"\"The observation can't be accepted; nothing was stored.\"\"\"\n\n\ndef receive_observation(conn: sqlite3.Connection, station: str, signal_db: float) -> str:\n    \"\"\"Producer side: validate, then store the observation and its event together.\n\n    Producer tables:\n      observations(id INTEGER PRIMARY KEY, station TEXT NOT NULL, signal_db REAL NOT NULL)\n      outbox(position INTEGER PRIMARY KEY, event_id TEXT NOT NULL UNIQUE,\n             type TEXT NOT NULL, payload TEXT NOT NULL, published_at TEXT)\n\n    - station must be a str that isn't blank; it is stored stripped.\n    - signal_db must be an int or float (not a bool), finite, from -200 to 50.\n    - Anything else raises InvalidObservation before touching the database.\n    - One transaction: the observation and an \"ObservationReceived\" outbox row\n      with a new event_id and a JSON payload of observation_id, station and\n      signal_db. Return the event_id.\n    \"\"\"\n    pass\n\n\ndef publish_pending(conn: sqlite3.Connection, broker) -> int:\n    \"\"\"Relay: send pending events in order, marking each after the broker takes it.\n\n    Call broker.send(message) with event_id, type and the payload's fields.\n    Stop at the first failure, leaving that event and later ones pending, and\n    let the error propagate. Return how many were sent.\n    \"\"\"\n    pass\n\n\ndef consume(conn: sqlite3.Connection, message: dict) -> str:\n    \"\"\"Consumer side: count each observation once for its station.\n\n    Consumer tables:\n      processed_events(event_id TEXT PRIMARY KEY, observation_id INTEGER NOT NULL,\n                       outcome TEXT NOT NULL)\n      counted_observations(observation_id INTEGER PRIMARY KEY)\n      station_tallies(station TEXT PRIMARY KEY, observations INTEGER NOT NULL)\n\n    Return \"applied\", \"duplicate\" (this event_id was handled before) or\n    \"already_counted\" (a new event_id for an observation already counted;\n    record the event_id with that outcome). Marker, identity and tally commit\n    together, before returning. Other database errors propagate.\n    \"\"\"\n    pass\n",
  "instructions": "Implement receive_observation(conn, station, signal_db), publish_pending(conn, broker) and consume(conn, message). The producer and consumer use separate SQLite files. receive_observation validates first: station is a non-blank str, stored stripped; signal_db is an int or float, not a bool, finite, from -200 to 50 inclusive; anything else raises InvalidObservation with nothing stored. It then writes the observation and an ObservationReceived outbox row in one transaction and returns the event_id. publish_pending sends pending events in order and marks each after the broker accepts it, stopping at the first failure and letting the error propagate. consume counts the observation for its station once: \"applied\", \"duplicate\" for an event_id seen before, or \"already_counted\" for a new event_id whose observation was already counted (recorded with that outcome). The tests take the broker down, kill the publisher after the broker accepted an event, fail a consumer write, replay an event under a new id, and finish with a seeded run of 30 observations through refused sends and duplicate deliveries, where every observation must be counted exactly once.",
  "expectedFunction": "consume",
  "hints": [
    "Validate before opening a transaction, so an invalid observation stores nothing.",
    "The outbox prevents lost events; the consumer's markers prevent double counting. You need both.",
    "Use ON CONFLICT DO NOTHING and the row count, for the event id and for the observation id.",
    "Mark each event published only after broker.send returns, and commit each mark on its own."
  ],
  "timeLimitSeconds": 15,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "happy-path",
      "name": "End to end",
      "description": "Three observations travel from producer to consumer and are counted per station, with names stripped.",
      "visibility": "public",
      "testId": "lab_happy_path",
      "points": 10
    },
    {
      "id": "validation",
      "name": "Validation",
      "description": "Blank stations, bools, strings, None, non-finite and out-of-range readings raise InvalidObservation and store nothing.",
      "visibility": "public",
      "testId": "lab_validation",
      "points": 10
    },
    {
      "id": "bounds-are-inclusive",
      "name": "Inclusive bounds",
      "description": "Readings of exactly -200 and 50 are accepted.",
      "visibility": "public",
      "testId": "lab_bounds_are_inclusive",
      "points": 5
    },
    {
      "id": "producer-is-atomic",
      "name": "Atomic producer",
      "description": "When the outbox write fails, the observation rolls back with it.",
      "visibility": "public",
      "testId": "lab_producer_is_atomic",
      "points": 10
    },
    {
      "id": "outage-then-recovery",
      "name": "Outage and recovery",
      "description": "A refused send leaves the rest pending in order; after recovery every observation is counted.",
      "visibility": "public",
      "testId": "lab_outage_then_recovery",
      "points": 15
    },
    {
      "id": "crash-after-accept-counts-once",
      "name": "Crash after accept",
      "description": "The publisher dies after the broker accepted an event; it is sent again with the same id and counted once.",
      "visibility": "hidden",
      "testId": "lab_crash_after_accept_counts_once",
      "points": 15
    },
    {
      "id": "republished-observation",
      "name": "Replayed under a new id",
      "description": "An operator replays an event with a new id: already_counted, then duplicate, and the tally stays 1.",
      "visibility": "public",
      "testId": "lab_republished_observation",
      "points": 10
    },
    {
      "id": "consumer-failure-is-redelivered",
      "name": "Consumer failure",
      "description": "A failed consumer write keeps nothing, and the redelivered event is applied once.",
      "visibility": "hidden",
      "testId": "lab_consumer_failure_is_redelivered",
      "points": 10
    },
    {
      "id": "seeded-chaos-keeps-the-invariant",
      "name": "Seeded chaos",
      "description": "Thirty observations through refused sends and duplicate deliveries: every station's tally matches what was recorded.",
      "visibility": "hidden",
      "testId": "lab_seeded_chaos_keeps_the_invariant",
      "points": 15
    }
  ],
  "optional": true,
  "tags": [
    "transactional-outbox",
    "idempotency",
    "sqlite",
    "testing"
  ]
});
