import sqlite3

# Schema (created by the tests; progress starts as (1, 0)):
#   balances(account TEXT PRIMARY KEY, amount INTEGER NOT NULL)
#   applied(event_id TEXT PRIMARY KEY)          -- yours to use for deduplication
#   quarantine(offset INTEGER PRIMARY KEY, event_id TEXT, reason TEXT NOT NULL)
#   progress(id INTEGER PRIMARY KEY CHECK (id = 1), last_offset INTEGER NOT NULL)
#
# Connections are in autocommit mode: use BEGIN, COMMIT and ROLLBACK yourself.


class CheckpointProcessor:
    def __init__(self, connect, crash):
        self.connect = connect  # call it to get a new sqlite3.Connection
        self.crash = crash      # call crash(point, offset) at each boundary below

    def run(self, events: list[dict]) -> None:
        """Process, in order, every event whose offset is above progress.last_offset.

        Each event looks like {"offset": 3, "event_id": "e3", "account": "radio",
        "amount": 30}. A valid event has a non-empty str event_id and account and
        an int amount > 0; its business effect adds amount to the account's row
        in balances. An event_id that was already applied (even at a different
        offset) must not be applied again. An invalid event gets one row in
        quarantine (with a reason) instead, and processing continues.

        After each event, progress.last_offset is that event's offset. Never let
        it get ahead of what is durably done.

        Call self.crash(point, offset) for every event, at these boundaries:
          "before_commit"    - its writes are made but not yet committed
          "after_effect"     - its effect (or quarantine row) is committed
          "after_checkpoint" - last_offset = offset is committed
        crash() may raise: roll back if needed, then let the exception propagate.
        If the effect and the checkpoint commit together, call "after_effect" and
        "after_checkpoint" one after the other, right after that commit.
        """
        pass
