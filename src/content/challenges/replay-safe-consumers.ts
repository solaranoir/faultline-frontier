import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Echo That Arrived Twice: Replay-Safe Consumers (issue 329): targeted duplicate detection by event and by business identity. */
export const replaySafeConsumersChallenge = CodingChallengeSchema.parse({
  "id": "challenge-replay-safe-consumers",
  "title": "The Echo That Arrived Twice: Count It Once",
  "description": "Count each radio observation once, whether its event is redelivered, published twice under new ids, or delivered to two consumers at the same moment.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import sqlite3\n\n\ndef handle_observation_received(conn: sqlite3.Connection, event: dict) -> str:\n    \"\"\"Count one radio observation for its station, exactly once.\n\n    event: {\"event_id\": str, \"type\": \"ObservationReceived\",\n            \"observation_id\": int, \"station\": str, \"signal_db\": float}\n\n    Tables:\n      processed_events(event_id TEXT PRIMARY KEY, observation_id INTEGER NOT NULL,\n                       outcome TEXT NOT NULL)\n      counted_observations(observation_id INTEGER PRIMARY KEY)\n      station_tallies(station TEXT PRIMARY KEY CHECK (length(station) > 0),\n                      observations INTEGER NOT NULL)\n\n    In one transaction, committed before returning:\n    - event_id already in processed_events: return \"duplicate\" and change nothing.\n    - A new event_id for an observation_id that was already counted (the\n      producer published the same observation twice): record the event_id\n      with outcome \"already_counted\", leave the tally alone, and return\n      \"already_counted\".\n    - Otherwise record the event_id with outcome \"applied\", record the\n      observation_id, add 1 to the station's tally, and return \"applied\".\n    - Any other database error (for example a CHECK constraint failing on a\n      malformed event) is not a duplicate: let it propagate, with nothing kept.\n    - Two deliveries of the same event at the same moment must still count once.\n    \"\"\"\n    pass\n",
  "instructions": "Implement handle_observation_received(conn, event) against processed_events(event_id, observation_id, outcome), counted_observations(observation_id) and station_tallies(station, observations). In one transaction, committed before returning: an event_id already recorded returns \"duplicate\" and changes nothing. A new event_id for an observation_id already counted records the event_id with outcome \"already_counted\", leaves the tally alone and returns \"already_counted\". Otherwise record the event_id as \"applied\", record the observation_id, add 1 to the station's tally and return \"applied\". Detect duplicates precisely, with INSERT ... ON CONFLICT DO NOTHING and the row count, not by catching every IntegrityError: a malformed event that breaks another constraint must raise, and keep nothing. If any write fails, everything rolls back so the broker can redeliver. Two deliveries of the same event at the same moment must still count once.",
  "expectedFunction": "handle_observation_received",
  "hints": [
    "INSERT INTO processed_events ... ON CONFLICT (event_id) DO NOTHING inserts 0 rows for a duplicate: check cursor.rowcount.",
    "The event id says whether this delivery was seen. The observation id says whether the business effect already happened. Check both.",
    "Catching sqlite3.IntegrityError treats every broken constraint as a duplicate, including a malformed event.",
    "Reading processed_events first and inserting afterwards leaves a gap: two consumers can both read \"not seen\"."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "first-delivery-applies",
      "name": "First delivery applies",
      "description": "The first delivery records the event, the observation and a tally of 1, committed before the function returns.",
      "visibility": "public",
      "testId": "rc_first_delivery_applies",
      "points": 15
    },
    {
      "id": "redelivery-is-a-duplicate",
      "name": "Redelivery is harmless",
      "description": "Three deliveries of the same event return applied, duplicate, duplicate, and the tally is 1.",
      "visibility": "public",
      "testId": "rc_redelivery_is_a_duplicate",
      "points": 15
    },
    {
      "id": "new-event-id-same-observation",
      "name": "Same observation, new event id",
      "description": "A second event for an observation already counted returns already_counted, is recorded with that outcome, and leaves the tally at 1.",
      "visibility": "public",
      "testId": "rc_new_event_id_same_observation",
      "points": 20
    },
    {
      "id": "other-errors-are-not-duplicates",
      "name": "Errors aren't duplicates",
      "description": "An event that breaks the station CHECK raises IntegrityError and keeps no marker, so it isn't mistaken for done.",
      "visibility": "public",
      "testId": "rc_other_errors_are_not_duplicates",
      "points": 15
    },
    {
      "id": "failure-rolls-back-for-redelivery",
      "name": "Fail, roll back, redeliver",
      "description": "The tally write fails: marker, identity and tally all roll back, and the redelivered event is applied once.",
      "visibility": "hidden",
      "testId": "rc_failure_rolls_back_for_redelivery",
      "points": 15
    },
    {
      "id": "concurrent-redelivery-counts-once",
      "name": "Two consumers at once",
      "description": "Two consumers get the same event and are paused after every read until both have read: one applies, one reports a duplicate, the tally is 1.",
      "visibility": "hidden",
      "testId": "rc_concurrent_redelivery_counts_once",
      "points": 20
    }
  ],
  "tags": [
    "idempotency",
    "event-driven",
    "sqlite",
    "testing"
  ]
});
