import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Dispatch That Never Left: Transactional Outboxes (issue 329): an atomic outbox write and a publisher that survives broker failures. */
export const transactionalOutboxChallenge = CodingChallengeSchema.parse({
  "id": "challenge-transactional-outbox",
  "title": "The Dispatch That Never Left: Write It Down First",
  "description": "Store an observation and its event in one transaction, then publish pending events in order through a broker that fails on schedule.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import json\nimport sqlite3\nimport uuid\n\n\ndef record_observation(conn: sqlite3.Connection, station: str, signal_db: float) -> str:\n    \"\"\"Store an observation and its ObservationReceived event; return the event id.\n\n    Tables:\n      observations(id INTEGER PRIMARY KEY, station TEXT NOT NULL, signal_db REAL NOT NULL)\n      outbox(position INTEGER PRIMARY KEY, event_id TEXT NOT NULL UNIQUE,\n             type TEXT NOT NULL, payload TEXT NOT NULL, published_at TEXT)\n\n    - Insert the observation and one outbox row in the same transaction:\n      both commit, or neither does. A database error propagates.\n    - The outbox row has type \"ObservationReceived\", published_at NULL, a new\n      event_id (str(uuid.uuid4())), and a JSON payload with observation_id,\n      station and signal_db.\n    - Never leave a transaction open.\n    \"\"\"\n    pass\n\n\ndef publish_pending(conn: sqlite3.Connection, broker) -> int:\n    \"\"\"Send unpublished outbox events in position order; return how many were sent.\n\n    - For each pending row, call broker.send(message) with a dict holding\n      event_id, type, and the payload's fields; then mark that row published\n      (set published_at) and commit before sending the next one.\n    - If broker.send raises, stop: leave that event and every later one\n      pending, keep the ones already marked, and let the error propagate.\n    - Don't hold a transaction open while calling the broker.\n    - The same event must always be sent with the same event_id.\n    \"\"\"\n    pass\n",
  "instructions": "Implement record_observation(conn, station, signal_db) and publish_pending(conn, broker). record_observation inserts into observations and inserts one outbox row in the same transaction: type \"ObservationReceived\", published_at NULL, a new event_id from uuid.uuid4(), and a JSON payload with observation_id, station and signal_db. It returns the event_id. publish_pending reads unpublished rows in position order, calls broker.send with a dict of event_id, type and the payload's fields, then sets published_at and commits before sending the next. When broker.send raises, stop: that event and every later one stay pending, events already marked stay marked, and the error propagates. Don't hold a transaction open while calling the broker, and always send an event with the id it was stored with. Return how many were sent. The tests fail a write partway through, take the broker down, refuse one send in the middle, and kill the publisher after the broker accepted an event but before it was marked.",
  "expectedFunction": "publish_pending",
  "hints": [
    "with conn: around both INSERTs makes them commit together, or not at all.",
    "Choose the event_id once, in record_observation, and store it. The publisher reads it back; it never makes a new one.",
    "Send, then mark. Marking first loses the event if the send fails.",
    "Commit each mark on its own. One transaction around the whole loop would undo earlier marks when a later send fails."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "record-writes-both",
      "name": "Observation and event together",
      "description": "Recording writes the observation and one unpublished ObservationReceived row with the returned event_id and the right payload.",
      "visibility": "public",
      "testId": "ob_record_writes_both",
      "points": 15
    },
    {
      "id": "producer-rolls-back-together",
      "name": "Neither without the other",
      "description": "When the second write fails, the error propagates and there is no observation without its event, and no event without its observation.",
      "visibility": "public",
      "testId": "ob_producer_rolls_back_together",
      "points": 15
    },
    {
      "id": "publish-sends-in-order-and-marks",
      "name": "Sends in order and marks",
      "description": "Three events go out in the order they were written, each is marked published, and a second run sends nothing.",
      "visibility": "public",
      "testId": "ob_publish_sends_in_order_and_marks",
      "points": 15
    },
    {
      "id": "broker-outage-keeps-events",
      "name": "An outage loses nothing",
      "description": "With the broker down, the error propagates and nothing is marked; when it recovers, both events are sent.",
      "visibility": "public",
      "testId": "ob_broker_outage_keeps_events",
      "points": 15
    },
    {
      "id": "failure-midway-keeps-order",
      "name": "A failure in the middle",
      "description": "The broker refuses the second send: the first stays marked, the others wait in order, and the broker is never called inside a transaction.",
      "visibility": "hidden",
      "testId": "ob_failure_midway_keeps_order",
      "points": 15
    },
    {
      "id": "crash-after-accept-resends-same-id",
      "name": "Crash after the broker accepted",
      "description": "The publisher dies after the broker took the event but before marking it. The restarted publisher sends it again, with the same event_id.",
      "visibility": "hidden",
      "testId": "ob_crash_after_accept_resends_same_id",
      "points": 15
    },
    {
      "id": "event-ids-are-stable-and-unique",
      "name": "Stable, unique ids",
      "description": "Two equal readings get two event ids, chosen at write time and stored, and sent unchanged after a failed attempt.",
      "visibility": "hidden",
      "testId": "ob_event_ids_are_stable_and_unique",
      "points": 10
    }
  ],
  "tags": [
    "transactional-outbox",
    "sqlite",
    "event-driven",
    "testing"
  ]
});
