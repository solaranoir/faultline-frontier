import json
import sqlite3

# Schema (created by the tests):
#   entities(entity TEXT PRIMARY KEY, version INTEGER NOT NULL, status TEXT NOT NULL)
#   processed(message_id TEXT PRIMARY KEY)
#   changes(id INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL,
#           version INTEGER NOT NULL, status TEXT NOT NULL)   -- one row per applied event
#   dead_letters(message_id TEXT PRIMARY KEY, body TEXT NOT NULL, reason TEXT NOT NULL)
#
# Connections are in autocommit mode: use BEGIN (or BEGIN IMMEDIATE), COMMIT and
# ROLLBACK yourself. Database errors propagate, so the broker redelivers.


class Projection:
    def __init__(self, connect):
        self.connect = connect  # call it to get a new sqlite3.Connection

    def handle(self, message: dict) -> str:
        """Process one delivery: {"message_id": "m1", "body": '<JSON text>'}.

        A valid body is a JSON object with "entity" (str), "version" (int) and
        "status" (str). Return one of:
          "duplicate"   - this message_id was already handled; change nothing
          "applied"     - version is newer than the stored one (or the entity is
                          new): update entities and add a row to changes
          "stale"       - version is not newer; leave the entity alone
          "quarantined" - the body is malformed: store it unchanged in
                          dead_letters with a reason
        Every handled message_id is recorded in processed, in the same
        transaction as its effect. If anything fails before the commit, nothing
        is stored, so redelivery processes the message normally.
        """
        pass

    def state(self) -> dict:
        """Return {entity: {"version": ..., "status": ...}} for every entity."""
        pass
