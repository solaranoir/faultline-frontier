import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Shipment That Arrived Twice (issue 287): an idempotent event handler. */
export const shipmentArrivedTwiceChallenge = CodingChallengeSchema.parse({
  "id": "challenge-shipment-arrived-twice",
  "title": "The Shipment That Arrived Twice: An Idempotent Handler",
  "description": "Apply each shipment event exactly once however often it is delivered, by recording its id in the same transaction as its effect.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import sqlite3\n\n\ndef handle_shipment(conn: sqlite3.Connection, event: dict) -> bool:\n    \"\"\"Apply a shipment event at most once, however often it is delivered.\n\n    event looks like {\"event_id\": \"S-118\", \"outpost\": \"sage\", \"crates\": 5}.\n\n    Tables:\n      stock(outpost TEXT PRIMARY KEY, crates INTEGER NOT NULL, ...)\n      processed_events(event_id TEXT PRIMARY KEY)\n\n    - A new event: add its crates to the outpost's stock, record its\n      event_id in processed_events, commit both together, return True.\n    - An event_id already recorded: change nothing and return False.\n    - An outpost with no stock row: raise KeyError(outpost), record nothing.\n    - If anything fails, neither the stock change nor the event_id may\n      be committed, and the exception reaches the caller.\n\n    The same event can be delivered to two workers at once, each with its\n    own connection. Use conn.execute().\n    \"\"\"\n    pass\n",
  "instructions": "Implement handle_shipment(conn, event), where event is a dict such as {\"event_id\": \"S-118\", \"outpost\": \"sage\", \"crates\": 5}. The tables are stock(outpost TEXT PRIMARY KEY, crates INTEGER NOT NULL, ...) and processed_events(event_id TEXT PRIMARY KEY). For a new event, add its crates to the outpost's stock and record its event_id in processed_events, committing both together, and return True. For an event_id already recorded, change nothing and return False. For an outpost with no stock row, raise KeyError(outpost) and record nothing. If anything fails, for example a database constraint, neither change may be committed and the exception reaches the caller, so the event can still be applied later. The same event can be delivered to two workers at once, each with its own connection; exactly one of them may apply it, and the other returns False without raising. Use conn.execute(). Do not change the function signature.",
  "expectedFunction": "handle_shipment",
  "hints": [
    "`with conn:` wraps statements in one transaction: it commits when the block ends normally and rolls back when an exception leaves it.",
    "Looking up the event_id before inserting it leaves a gap for a concurrent duplicate. Let the primary key decide instead.",
    "INSERT ... ON CONFLICT (event_id) DO NOTHING sets rowcount to 0 when the id was already there."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "new",
      "name": "A new event applies",
      "description": "S-118 adds 5 crates and records its id, both committed.",
      "visibility": "public",
      "testId": "shipment_new_event_applied",
      "points": 15
    },
    {
      "id": "redelivery",
      "name": "A redelivery is ignored",
      "description": "Delivering S-118 again returns False and changes nothing.",
      "visibility": "public",
      "testId": "shipment_redelivery_ignored",
      "points": 20
    },
    {
      "id": "distinct",
      "name": "Distinct events all apply",
      "description": "Three different event ids, for two outposts, each apply once.",
      "visibility": "public",
      "testId": "shipment_distinct_events_both_apply",
      "points": 15
    },
    {
      "id": "rollback",
      "name": "A failure leaves nothing behind",
      "description": "An over-capacity shipment and an unknown outpost commit nothing, and the failed event can be applied later.",
      "visibility": "public",
      "testId": "shipment_failure_rolls_back",
      "points": 25
    },
    {
      "id": "concurrent",
      "name": "Concurrent duplicates apply once",
      "description": "Two workers deliver the same event at once: one returns True, the other False, and the stock changes once.",
      "visibility": "hidden",
      "testId": "shipment_concurrent_duplicates_apply_once",
      "points": 25
    }
  ],
  "tags": [
    "idempotency",
    "messaging",
    "transactions",
    "sqlite"
  ]
});
