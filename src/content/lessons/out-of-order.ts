import { LessonSchema } from "../../schemas/lesson";

/** Distributed Systems & Python Daily, November 15 (issue 41). Revised for issue 330: version guards, deduplication and quarantine; the reorder buffer, caching and contract material moved to their own lessons. */
export const outOfOrderLesson = LessonSchema.parse({
  id: "lesson-out-of-order-01",
  slug: "out-of-order",
  title: "The Out-of-Order Outpost: Version Guards, Redelivery, and Quarantine",
  summary:
    "Messages arrive in a different order from the events they describe, and some arrive twice. Apply replacement-state events with a conditional write the database checks, record every message's identity in the same transaction as its outcome, quarantine what can never succeed, and test the whole consumer against shuffled, repeated and concurrent deliveries.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-out-of-order",
  estimatedMinutes: 35,
  learningObjectives: [
    "Distinguish replacement-state events, incremental effects and strictly ordered streams, and choose the right defense for each",
    "Apply only newer versions with one conditional write, and say what rowcount does and doesn't prove",
    "Record each message's identity, including stale ones, in the same transaction as its outcome",
    "Reason about a known rollback, a commit, an uncertain commit and a failed acknowledgement",
    "Quarantine malformed and invalid messages with their original body and a reason, and retry transient failures",
    "Test with every arrival order, a reference model, and concurrent consumers on a real database file",
  ],
  prerequisites: [
    "The Echo That Arrived Twice: Replay-Safe Consumers",
    "The Missing Dispatch: Reorder Buffers and Sequence Gaps",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Outpost tracks account status from a stream of events. Two partitions and a retry put the events for account A on the wire as version 3, then 1, then 2. A consumer that trusts arrival order ends the morning with A approved instead of active, and nothing ever raised an error. Then a crash after a commit sends one message again, and a producer bug sends a body that isn't JSON. Today: keeping per-entity state correct whatever order, and however many times, the messages arrive.",
    },
    {
      type: "text",
      content:
        "1. Arrival order is not event order. Partitions, retries and parallel consumers all reorder messages. What to do about it depends on what the events mean. A replacement-state event says what an entity is now: 'account A is active, version 3'. Only the newest version matters, so an older one that arrives late can be recognized and skipped. An incremental effect says what changed: 'deposit 30'. Every effect counts, so none can be skipped as old; effects need deduplication, so each is applied once. A strictly ordered stream, such as a ledger with running balances, needs every entry, in order, and must wait for gaps; The Missing Dispatch covers that. This lesson is about the first kind, with the deduplication every kind needs.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Replacement state, incremental effects and strict order behave differently."""

ARRIVAL = [("A", 3, "active"), ("A", 1, "pending"), ("A", 2, "approved")]


def latest_by_arrival(events):
    state = {}
    for account, version, status in events:
        state[account] = (version, status)  # last arrival wins
    return state


def latest_by_version(events):
    state = {}
    for account, version, status in events:
        if account not in state or version > state[account][0]:
            state[account] = (version, status)
    return state


def test_replacement_events_need_only_the_newest_version():
    assert latest_by_arrival(ARRIVAL) == {"A": (2, "approved")}  # version 3 lost
    assert latest_by_version(ARRIVAL) == {"A": (3, "active")}


def test_incremental_effects_cannot_be_version_guarded():
    # Three deposits to one account. Each is an effect, not a replacement:
    # the balance needs all of them, so skipping "older" ones loses money.
    deposits = [(3, 30), (1, 10), (2, 20)]  # (version, amount) in arrival order
    newest_only, balance = 0, 0
    for version, amount in deposits:
        if version > newest_only:
            balance += amount
            newest_only = version
    assert balance == 30  # 10 and 20 were "stale", but they were real deposits
    assert sum(amount for _, amount in deposits) == 60


def test_strictly_ordered_streams_must_wait_for_gaps():
    # A ledger keeps a running total, so entry 3 can't be applied before 2:
    # the total after "3" would be a number that never existed.
    entries = {1: 10, 2: -5, 3: 20}
    totals, total, next_seq, pending = [], 0, 1, {}
    for seq in (1, 3, 2):  # arrival order
        pending[seq] = entries[seq]
        while next_seq in pending:  # release only the next one in sequence
            total += pending.pop(next_seq)
            totals.append(total)
            next_seq += 1
    assert totals == [10, 5, 25]  # 3 waited for 2; The Missing Dispatch covers gaps`,
      explanation:
        "Executable with pytest. Last-arrival-wins loses version 3. Newest-version-wins is right for replacement state and wrong for deposits, where it drops 30 of 60. The ledger needs entry 2 before entry 3, so it waits.",
    },
    {
      type: "text",
      content:
        "2. One conditional write. Each replacement event carries the entity's ID and its version, a number the entity's owner increases by one for every change. The version must come from that single authority (the service that owns account A, in the same transaction as the change), not from clocks on different machines, which disagree. The projection table holds one row per entity, and an upsert with a WHERE clause applies an event only if its version is strictly greater than the stored one. An equal version is not newer: it is a redelivery, or two different events claiming one version, and either way the stored row stays. Each entity's row is compared only with its own events, so B's history never blocks A's. rowcount says whether the statement changed the row, which is statement success; the change is durable only once COMMIT returns. Deletions need the same care: store a deletion as a version with a deleted status (a tombstone) rather than removing the row, or a stale update arriving later finds no row and recreates the entity. Validate before writing, too: a version that is a string or a boolean must never reach the comparison.",
    },
    {
      type: "code",
      language: "python",
      code: `"""A latest-state projection guarded by entity version (teaching example)."""

import sqlite3

SCHEMA = """
CREATE TABLE IF NOT EXISTS accounts (
    account_id TEXT PRIMARY KEY,
    version    INTEGER NOT NULL CHECK (version >= 1),
    status     TEXT    NOT NULL
);
"""

APPLY_IF_NEWER = """
INSERT INTO accounts (account_id, version, status)
VALUES (:account_id, :version, :status)
ON CONFLICT (account_id) DO UPDATE
    SET version = excluded.version,
        status  = excluded.status
    WHERE excluded.version > accounts.version
"""


def connect(path=":memory:"):
    db = sqlite3.connect(
        path, isolation_level=None
    )  # we write BEGIN and COMMIT ourselves
    db.executescript(SCHEMA)
    return db


def apply_event(db, event: dict) -> bool:
    """Apply one replacement-state event if it is newer. True if it changed the row."""
    db.execute("BEGIN IMMEDIATE")
    try:
        changed = db.execute(APPLY_IF_NEWER, event).rowcount == 1
        db.execute("COMMIT")  # changed means nothing until this returns
    except BaseException:
        db.execute("ROLLBACK")
        raise
    return changed


def state(db) -> dict:
    rows = db.execute("SELECT account_id, version, status FROM accounts")
    return {a: (v, s) for a, v, s in rows}`,
      explanation:
        "The whole guard is the WHERE clause on DO UPDATE: excluded is the row that was proposed, accounts is the row that is stored. BEGIN IMMEDIATE takes the write lock before reading anything, and the except branch rolls back on any error, including KeyboardInterrupt, so a failure leaves nothing half-done.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Version guards: every arrival order ends at the newest version."""

import itertools
import random

import pytest

from projection import apply_event, connect, state

EVENTS = [
    {"account_id": "A", "version": 1, "status": "pending"},
    {"account_id": "A", "version": 2, "status": "approved"},
    {"account_id": "A", "version": 3, "status": "active"},
    {"account_id": "B", "version": 1, "status": "created"},
]


def reference(events):
    """An independent model: the highest version per account wins."""
    best = {}
    for e in events:
        current = best.get(e["account_id"])
        if current is None or e["version"] > current[0]:
            best[e["account_id"]] = (e["version"], e["status"])
    return best


@pytest.mark.parametrize("order", list(itertools.permutations(EVENTS)))
def test_every_arrival_order_ends_at_the_newest_version(order):
    db = connect()
    for event in order:
        apply_event(db, event)
    assert state(db) == {"A": (3, "active"), "B": (1, "created")}


def test_an_equal_version_is_not_newer():
    db = connect()
    assert apply_event(db, {"account_id": "A", "version": 5, "status": "active"})
    assert not apply_event(db, {"account_id": "A", "version": 5, "status": "frozen"})
    assert state(db) == {"A": (5, "active")}  # a redelivery or a conflicting duplicate


def test_random_streams_match_the_reference_and_never_go_backwards():
    rng = random.Random(330)
    for _ in range(200):
        events = [
            {
                "account_id": rng.choice("ABC"),
                "version": rng.randint(1, 8),
                "status": f"s{rng.randint(1, 3)}",
            }
            for _ in range(rng.randint(1, 25))
        ]
        db, seen = connect(), {}
        for e in events:
            apply_event(db, e)
            now = state(db)
            for account, (version, _) in now.items():
                assert version >= seen.get(account, 0)  # monotonic: never moves back
            seen = {a: v for a, (v, _) in now.items()}
        model = reference(events)
        assert state(db) == model  # equal versions: the first to arrive stays`,
      explanation:
        "All 24 orders of four events end in the same state, an equal version changes nothing, and 200 random streams are checked after every event: no version ever moves backwards, and the final state matches reference(), a separate model of 'highest version wins, first arrival keeps a tie' that shares no code with the SQL.",
    },
    {
      type: "text",
      content:
        "3. Check and write in one statement. Reading the version, comparing in Python and then writing looks equivalent, and is not. Two consumers can both read version 1; one writes 3, then the other writes 2, because its check used a value that was no longer true. The conditional write compares against the row as it is at the moment of writing. A regression test for this doesn't need threads and luck: open two connections to one database file and interleave their steps by hand, so the losing order happens on every run.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Two consumers, one file-backed database, interleaved step by step."""

import sqlite3

from projection import APPLY_IF_NEWER, connect


def two_consumers(tmp_path):
    path = tmp_path / "accounts.db"
    setup = connect(path)
    setup.execute("INSERT INTO accounts VALUES ('A', 1, 'pending')")
    setup.close()
    return sqlite3.connect(path, isolation_level=None), sqlite3.connect(
        path, isolation_level=None
    )


def stored(db):
    return db.execute("SELECT version, status FROM accounts").fetchone()


def test_read_then_write_loses_the_newer_version(tmp_path):
    c1, c2 = two_consumers(tmp_path)
    (v1,) = c1.execute(
        "SELECT version FROM accounts"
    ).fetchone()  # c1 reads 1, plans to write 2
    (v2,) = c2.execute(
        "SELECT version FROM accounts"
    ).fetchone()  # c2 reads 1, plans to write 3
    if 3 > v2:
        c2.execute("UPDATE accounts SET version = 3, status = 'active'")
    if 2 > v1:  # c1's check used a value that is no longer true
        c1.execute("UPDATE accounts SET version = 2, status = 'approved'")
    assert stored(c1) == (2, "approved")  # version 3 was overwritten by an older event


def test_the_conditional_write_checks_at_the_moment_of_writing(tmp_path):
    c1, c2 = two_consumers(tmp_path)
    c2.execute(APPLY_IF_NEWER, {"account_id": "A", "version": 3, "status": "active"})
    changed = c1.execute(
        APPLY_IF_NEWER, {"account_id": "A", "version": 2, "status": "approved"}
    ).rowcount
    assert changed == 0  # the database compared against version 3, not a stale read
    assert stored(c1) == (3, "active")`,
      explanation:
        "Two connections, one file, steps in a fixed order. The read-then-write version ends at version 2, an older event over a newer one. The conditional write reports rowcount 0 and keeps version 3.",
    },
    {
      type: "text",
      content:
        "4. Record the message in the same transaction. Brokers commonly deliver at least once: a message is delivered again if it isn't acknowledged in time (the visibility timeout, in queues that use the term) or if the consumer's connection drops. So record each message ID in the database, in the same transaction as the outcome, and check it first. Record stale messages too: the decision 'stale' is an outcome, and recording it makes redelivery cheap and the accounting complete. Four failure points then behave predictably. A known rollback, an error before COMMIT, leaves nothing, so redelivery applies the event. A commit followed by a crash before the acknowledgement is redelivered and recognized as a duplicate. An uncertain commit, where COMMIT ran but its reply was lost, is the same: the retry finds the ID if the commit happened and applies the event if it didn't. Message IDs are unique only within a scope, usually one producer and topic, so include the scope if IDs could collide, and store a hash of the body so a reused ID with different content is flagged as a conflict instead of silently dropped. Keep IDs at least as long as the broker can redeliver. This is exactly-once processing of the effect within this database; it doesn't make effects elsewhere, such as an email sent from the handler, happen once.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Record each message's identity in the same transaction as its effect."""

import hashlib
import sqlite3

from projection import APPLY_IF_NEWER, SCHEMA

PROCESSED = """
CREATE TABLE IF NOT EXISTS processed (
    message_id  TEXT PRIMARY KEY,
    fingerprint TEXT NOT NULL,   -- a hash of the body, to spot a reused ID
    outcome     TEXT NOT NULL
);
"""


def open_db(path):
    db = sqlite3.connect(path, isolation_level=None)
    db.executescript(SCHEMA + PROCESSED)
    return db


def fingerprint(body: str) -> str:
    return hashlib.sha256(body.encode()).hexdigest()


def handle(db, message_id: str, body: str, event: dict) -> str:
    """Return applied, stale, duplicate or conflict. Raises if the database fails."""
    db.execute("BEGIN IMMEDIATE")
    try:
        row = db.execute(
            "SELECT fingerprint FROM processed WHERE message_id = ?", (message_id,)
        ).fetchone()
        if row is not None:
            db.execute("ROLLBACK")
            # Same ID, different body: a producer reused an ID. Don't guess.
            return "duplicate" if row[0] == fingerprint(body) else "conflict"
        changed = db.execute(APPLY_IF_NEWER, event).rowcount == 1
        outcome = "applied" if changed else "stale"
        db.execute(
            "INSERT INTO processed VALUES (?, ?, ?)",
            (message_id, fingerprint(body), outcome),
        )  # recorded for stale messages too, in the same transaction
        db.execute("COMMIT")
        return outcome
    except BaseException:
        if db.in_transaction:
            db.execute("ROLLBACK")
        raise`,
      explanation:
        "handle checks, applies and records in one transaction, and the except branch rolls back only if a transaction is still open, then re-raises. The fingerprint column is what tells a redelivery (same body) from a reused ID (different body).",
    },
    {
      type: "code",
      language: "python",
      code: `"""Known rollback, commit, uncertain commit and a failed acknowledgement."""

import json
import sqlite3

import pytest

from consumer import handle, open_db


def deliver(db, message_id, account, version, status):
    event = {"account_id": account, "version": version, "status": status}
    return handle(db, message_id, json.dumps(event, sort_keys=True), event)


def counts(db):
    return [
        db.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
        for t in ("accounts", "processed")
    ]


class FailsBeforeCommit(sqlite3.Connection):
    def execute(self, sql, *args):
        if sql.startswith("INSERT INTO processed"):
            raise sqlite3.OperationalError("disk I/O error (injected)")
        return super().execute(sql, *args)


class LosesTheReplyToCommit(sqlite3.Connection):
    def execute(self, sql, *args):
        cursor = super().execute(sql, *args)
        if sql == "COMMIT":
            raise ConnectionError("reply lost after COMMIT")  # it did commit
        return cursor


def test_a_known_rollback_leaves_nothing_so_redelivery_applies(tmp_path):
    path = tmp_path / "p.db"
    open_db(path).close()
    broken = sqlite3.connect(path, isolation_level=None, factory=FailsBeforeCommit)
    with pytest.raises(sqlite3.OperationalError):
        deliver(broken, "m1", "A", 3, "active")
    db = open_db(path)
    assert counts(db) == [0, 0]  # the change and the ID rolled back together
    assert deliver(db, "m1", "A", 3, "active") == "applied"


def test_an_uncertain_commit_is_safe_to_retry(tmp_path):
    path = tmp_path / "p.db"
    open_db(path).close()
    unsure = sqlite3.connect(path, isolation_level=None, factory=LosesTheReplyToCommit)
    with pytest.raises(ConnectionError):
        deliver(unsure, "m1", "A", 3, "active")  # did it commit? The caller can't tell.
    db = open_db(path)
    assert (
        deliver(db, "m1", "A", 3, "active") == "duplicate"
    )  # it had; the retry is harmless
    assert counts(db) == [1, 1]


def test_a_failed_ack_after_commit_is_recognized_after_a_restart(tmp_path):
    path = tmp_path / "p.db"
    db = open_db(path)
    assert deliver(db, "m1", "A", 3, "active") == "applied"
    db.close()  # the process dies before the broker hears back
    reopened = open_db(path)  # a new process, the same file
    assert deliver(reopened, "m1", "A", 3, "active") == "duplicate"


def test_stale_messages_are_recorded_too(tmp_path):
    db = open_db(tmp_path / "p.db")
    deliver(db, "m1", "A", 3, "active")
    assert deliver(db, "m2", "A", 2, "approved") == "stale"
    assert deliver(db, "m2", "A", 2, "approved") == "duplicate"  # decided once
    assert db.execute(
        "SELECT message_id, outcome FROM processed ORDER BY 1"
    ).fetchall() == [
        ("m1", "applied"),
        ("m2", "stale"),
    ]


def test_a_reused_message_id_with_a_different_body_is_a_conflict(tmp_path):
    db = open_db(tmp_path / "p.db")
    deliver(db, "m1", "A", 3, "active")
    assert deliver(db, "m1", "A", 4, "closed") == "conflict"  # not silently a duplicate`,
      explanation:
        "Each failure point is injected with a connection subclass, on a real database file. The restart test closes the database and opens the file again, as a new process would, and the message is still recognized. An in-memory set of seen IDs would pass every test that keeps one process alive, and fail this one.",
    },
    {
      type: "text",
      content:
        "5. Quarantine what can never succeed. Sort failures by whether a retry could help. A malformed message (not JSON) and a schema-invalid one (JSON, but version is the string '3', or missing) will fail the same way forever: quarantine them in a dead-letter table with the original body, byte for byte, and a reason a person can act on. A stale message is not a failure at all: it is handled, and recorded as stale. A transient failure, such as a lock timeout or a full disk, may succeed later: let the error propagate, don't acknowledge, and let the broker redeliver. A malformed body has no entity or version to identify it, so its identity is the broker's message ID. And if writing to quarantine itself fails, don't acknowledge: dropping the message would lose it for good. A Controlled Outcome for Every Message, later on the trail, covers poison messages under rebalancing and load.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Quarantine what can never succeed; let transient failures be retried."""

import json
import sqlite3

import pytest

DEAD_LETTERS = """
CREATE TABLE dead_letters (
    message_id TEXT PRIMARY KEY, body TEXT NOT NULL, reason TEXT NOT NULL
)
"""


def validate(body: str) -> tuple[dict | None, str | None]:
    try:
        event = json.loads(body)
    except ValueError as error:
        return None, f"malformed JSON: {error}"
    if not isinstance(event, dict):
        return None, "schema: body is not an object"
    if not isinstance(event.get("account_id"), str) or not isinstance(
        event.get("status"), str
    ):
        return None, "schema: account_id and status must be strings"
    version = event.get("version")
    if type(version) is not int or version < 1:  # bool is an int subclass: reject it
        return None, "schema: version must be a positive integer"
    return event, None


def on_delivery(db, message: dict, ack) -> str:
    """Acknowledge only after the outcome is committed."""
    event, reason = validate(message["body"])
    db.execute("BEGIN IMMEDIATE")
    try:
        if event is None:
            db.execute(
                "INSERT INTO dead_letters VALUES (?, ?, ?)",
                (
                    message["message_id"],
                    message["body"],
                    reason,
                ),  # the body, byte for byte
            )
            outcome = "quarantined"
        else:
            outcome = (
                "valid"  # the version guard and dedupe from sections 2 and 3 go here
            )
        db.execute("COMMIT")
    except BaseException:
        db.execute("ROLLBACK")
        raise  # no ack: the broker redelivers
    ack(message["message_id"])
    return outcome


def make_db():
    db = sqlite3.connect(":memory:", isolation_level=None)
    db.execute(DEAD_LETTERS)
    return db


@pytest.mark.parametrize(
    "body",
    [
        '{"account_id": "A", "version": 3',
        '["A", 3]',
        '{"account_id": "A", "version": "3", "status": "x"}',
        '{"account_id": "A", "version": true, "status": "x"}',
        '{"account_id": "A", "status": "x"}',
    ],
)
def test_malformed_and_invalid_bodies_are_quarantined_with_a_reason(body):
    db, acked = make_db(), []
    assert (
        on_delivery(db, {"message_id": "p1", "body": body}, acked.append)
        == "quarantined"
    )
    stored_body, reason = db.execute("SELECT body, reason FROM dead_letters").fetchone()
    assert stored_body == body and reason and acked == ["p1"]


def test_a_failed_quarantine_is_not_acknowledged():
    class Full(sqlite3.Connection):
        def execute(self, sql, *args):
            if sql.startswith("INSERT INTO dead_letters"):
                raise sqlite3.OperationalError("database or disk is full")
            return super().execute(sql, *args)

    db = sqlite3.connect(":memory:", isolation_level=None, factory=Full)
    db.execute(DEAD_LETTERS)
    acked = []
    with pytest.raises(sqlite3.OperationalError):
        on_delivery(db, {"message_id": "p1", "body": "{not json"}, acked.append)
    assert acked == []  # dropping it here would lose the message for good


def test_a_valid_event_is_not_quarantined():
    db, acked = make_db(), []
    body = json.dumps({"account_id": "A", "version": 1, "status": "pending"})
    assert on_delivery(db, {"message_id": "m1", "body": body}, acked.append) == "valid"
    assert db.execute("SELECT COUNT(*) FROM dead_letters").fetchone() == (0,)`,
      explanation:
        "validate returns a reason for every way a body can be wrong, including True as a version, which Python counts as an int. on_delivery acknowledges only after the quarantine commits; when the insert fails, the error propagates and nothing is acknowledged.",
    },
    {
      type: "text",
      content:
        "6. Test it under real concurrency. The final test runs everything at once: thirty versions and ten redeliveries, shuffled across six threads that start together at a barrier. Each thread opens its own connection to a database file, because a shared connection or an in-memory database would hide the locking that matters. Every outcome and every exception is collected, since an exception in a thread doesn't fail a test on its own. Then both results are checked: the state is the newest version, and the processed table holds every message exactly once.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Shuffled deliveries and redeliveries across threads, each with its own connection."""

import json
import random
import sqlite3
import threading

from consumer import handle, open_db


def test_concurrent_deliveries_end_at_the_newest_version_with_every_message_counted(
    tmp_path,
):
    path = tmp_path / "p.db"
    open_db(path).close()
    deliveries = []
    for v in range(1, 31):
        event = {"account_id": "A", "version": v, "status": f"s{v}"}
        deliveries.append((f"m{v}", json.dumps(event, sort_keys=True), event))
    rng = random.Random(330)
    deliveries += rng.sample(deliveries, 10)  # redeliveries
    rng.shuffle(deliveries)

    outcomes, errors, lock = [], [], threading.Lock()
    barrier = threading.Barrier(6)

    def worker(chunk):
        db = sqlite3.connect(
            path, isolation_level=None, timeout=10
        )  # its own connection
        barrier.wait()  # start together, to make overlap likely
        for message_id, body, event in chunk:
            try:
                result = handle(db, message_id, body, event)
            except Exception as exc:  # collect it: a lost exception hides a bug
                result = exc
            with lock:
                (errors if isinstance(result, Exception) else outcomes).append(result)
        db.close()

    threads = [
        threading.Thread(target=worker, args=(deliveries[i::6],)) for i in range(6)
    ]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert errors == []
    assert len(outcomes) == 40 and outcomes.count("duplicate") == 10
    db = open_db(path)
    assert db.execute("SELECT version, status FROM accounts").fetchone() == (30, "s30")
    assert db.execute("SELECT COUNT(*) FROM processed").fetchone() == (
        30,
    )  # every message, once`,
      explanation:
        "timeout=10 lets a connection wait for the write lock instead of failing at once. The assertion on the processed table checks the accounting, not just the final state.",
    },
    {
      type: "text",
      content:
        "15-MINUTE LAB: The Out-of-Order Outpost, a graded challenge in the Proving Grounds. Implement Projection.handle(message) and state() over SQLite. Public tests: the brief's five events end at A v3 active and B v2 active; a redelivered message, applied or stale, is reported as a duplicate and changes nothing; a database failure while recording either the change or the message ID leaves nothing behind, so redelivery applies it; malformed bodies are quarantined with their original text and a reason; and an equal version is stale while other entities keep their own histories. A hidden test runs 55 deliveries, with redeliveries, across eight threads.",
    },
    {
      type: "text",
      content:
        "7. Debrief. Know which kind of event you have. For replacement state, give each entity an authoritative version and apply it with one conditional write; equal is not newer, and deletions are tombstones. Record every message's identity, stale ones included, in the same transaction as its outcome, so rollbacks, uncertain commits and lost acknowledgements are all safe to retry. Quarantine what can never succeed, with its body and a reason, and never acknowledge a quarantine that didn't commit. Test every order, compare with a model, and run concurrent consumers against a real file.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Your consumer keeps the latest status per account, and some accounts end up with an older status than they should. What is wrong, and how do you fix it? Messages are arriving out of order, or being redelivered, and the consumer applies them in arrival order. Give every event a per-entity version from the entity's owner, and apply it with a conditional update that only succeeds for a newer version, so the check is atomic even with several consumers. Record each message ID, stale ones too, in the same transaction to make redelivery after a crash harmless, quarantine messages that can never parse, and test it by delivering shuffled and duplicated events concurrently and comparing the result with the expected latest state.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Message arrival order is not necessarily business-event order, and correctness must survive the difference.",
    },
  ],
  simulationId: "sim-out-of-order-01",
  quizId: "quiz-out-of-order-01",
  tags: ["event-driven", "ordering", "idempotency", "sqlite", "dead-letters", "testing"],
  published: true,
  version: 2,
});
