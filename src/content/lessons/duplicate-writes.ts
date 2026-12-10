import { LessonSchema } from "../../schemas/lesson";

export const duplicateWritesLesson = LessonSchema.parse({
  id: "lesson-duplicate-writes",
  slug: "duplicate-writes",
  title: "Duplicate Writes: The Phantom POST",
  summary:
    "A timeout can hide a successful commit. Use idempotency keys and atomic constraints so retries never double the effect.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 40,
  codingChallengeId: "challenge-warmup-dedupe",
  learningObjectives: [
    "Explain why a client timeout does not prove the server did nothing",
    "Identify the race in check-then-insert deduplication",
    "Use a unique constraint so the database enforces idempotency atomically",
    "Return the original outcome to a genuine duplicate request",
  ],
  content: [
    {
      type: "text",
      content:
        "Frontier scenario: a field station POSTs a signal observation. The database commits the row, but the HTTP response is lost on the way back. The client sees a timeout and retries. Without protection, the observation is now stored twice: a phantom POST.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "A timeout is ambiguous. The request may have failed before it committed anything, it may have committed while only the response was lost, or it may still be running and commit after the client has given up. The client cannot tell which, so a retry-safe API must be correct in all three cases.",
    },
    {
      type: "text",
      content:
        "1. Idempotency and idempotency keys. An operation is idempotent when performing it twice has the same effect as performing it once. Setting a value is naturally idempotent; adding a row is not, so a retried POST can write twice. An idempotency key makes a POST idempotent: the client gives each logical operation a unique ID and sends it with every attempt. The server stores the key with the effect, so it can recognize a repeat and answer it without doing the work again.",
    },
    {
      type: "text",
      content:
        "2. Generating and reusing keys. Generate the key once per logical operation, before the first attempt, and send the same key on every retry. A fresh key per attempt defeats the purpose: each retry looks like a new operation, and the phantom POST is back. Do not derive the key from the payload either: two identical readings taken a minute apart are two real observations. If the client can restart mid-retry, store the key with the pending operation. Keys need a scope and a lifetime. Random UUIDs can share one global unique constraint; if clients choose their own keys, scope the constraint per client. Servers usually keep keys for a limited time, often 24 hours; The Success Nobody Heard About covers expiry later on the trail.",
    },
    {
      type: "code",
      language: "python",
      code: `import uuid


def submit_wrong(send, body: dict, attempts: int = 3):
    """WRONG: a fresh key per attempt makes every retry a new operation."""
    for attempt in range(attempts):
        try:
            return send(body, idempotency_key=str(uuid.uuid4()))
        except TimeoutError:
            if attempt == attempts - 1:
                raise


def submit(send, body: dict, attempts: int = 3):
    """One key per logical operation, reused on every retry."""
    key = str(uuid.uuid4())                     # created once, before the loop
    for attempt in range(attempts):
        try:
            return send(body, idempotency_key=key)
        except TimeoutError:
            if attempt == attempts - 1:
                raise`,
      explanation:
        "Executable Python; send stands for whatever makes the HTTP call. submit_wrong() creates a key inside the loop, so a lost response followed by a retry stores the observation twice. submit() creates the key once, before the loop, so every attempt of this operation carries the same key.",
    },
    {
      type: "text",
      content:
        "3. A genuine retry or a conflicting reuse? A key identifies one request, so the server must also check that a repeat is the same request. It stores a fingerprint of the request body, a hash of a canonical form, next to the key. Same key and same fingerprint: a genuine retry, so replay the original answer. Same key and a different fingerprint: the client reused a key for a different request, by bug or by design. Replaying the stored answer would be wrong, and so would applying the new body, so reject it with a client error such as 422 and change nothing. The Phantom Commit: When a Timeout Is Not a Failure returns to fingerprints in more depth.",
    },
    {
      type: "text",
      content:
        "4. Why check-then-insert fails. The obvious approach is to look up the key and insert only if it is missing. Trace two retries of request-abc arriving together. T1 runs SELECT: no row. T2 runs SELECT: no row. T1 inserts and commits. T2 inserts. Without a unique constraint, the table now holds two rows for one key. With a unique constraint, T2's INSERT fails with a unique violation: no duplicate is stored, but a genuine retry receives a server error instead of the original answer. Either way the check protected nothing, because nothing stopped both requests from passing it before either inserted.",
    },
    {
      type: "code",
      language: "python",
      code: `# UNSAFE: two concurrent requests can both pass the check.
# Illustrative: db is a thin database helper, not a real library.
def record_observation(db, key: str, signal_db: int):
    query = "SELECT 1 FROM observations WHERE idempotency_key = %s"
    if db.fetch_one(query, key):
        return "duplicate"
    db.execute(
        "INSERT INTO observations (idempotency_key, signal_db) VALUES (%s, %s)",
        key, signal_db,
    )
    return "created"`,
      explanation:
        "Illustrative: db is a stand-in for a database helper, not a real library. Between the SELECT and the INSERT, another request with the same key can run the same SELECT. Both see nothing and both insert: two rows without a unique constraint, or a unique-violation error for the second request with one.",
    },
    {
      type: "code",
      language: "sql",
      code: `-- PostgreSQL. The key and the request's fingerprint live in the same row as
-- the observation, so the effect and its replay record commit together.
CREATE TABLE observations (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    idempotency_key  text NOT NULL UNIQUE,
    request_hash     text NOT NULL,
    station_id       text NOT NULL,
    signal_db        integer NOT NULL
);

INSERT INTO observations (idempotency_key, request_hash, station_id, signal_db)
VALUES ('request-abc', 'hash-1', 'mesa-7', -12)
ON CONFLICT (idempotency_key) DO NOTHING
RETURNING id;`,
      explanation:
        "PostgreSQL. The UNIQUE constraint on idempotency_key is what the ON CONFLICT clause relies on; without a unique index on that column, PostgreSQL rejects the statement. ON CONFLICT (idempotency_key) DO NOTHING makes the insert and the uniqueness check one atomic step: either this statement inserts the row or the key already exists. RETURNING id returns a row only when this statement inserted one; on a conflict it returns nothing, not the existing row, so the server must read the original separately.",
    },
    {
      type: "text",
      content:
        "5. Returning the original outcome. A genuine retry should receive the answer the first attempt would have received: the same status and the same observation ID. So when the insert returns no row, read the original by its key and replay it. That only works if the business effect and the replay information are committed atomically. If they were written separately, a crash between the two could leave an observation with no replay record, so the next retry writes it again, or a replay record for an effect that never happened. Here they are the same row. What if a retry arrives while the original transaction is still open? PostgreSQL makes the retry's INSERT wait for it. If the original commits, the insert does nothing and the retry reads and replays the committed row; if it rolls back, the retry's insert goes ahead. This relies on PostgreSQL's default READ COMMITTED isolation; under REPEATABLE READ or SERIALIZABLE, the same conflict raises a serialization failure that the caller must retry.",
    },
    {
      type: "code",
      language: "python",
      code: `import hashlib
import json

import psycopg


class KeyReuseError(Exception):
    """The key was already used for a different request (answer 422)."""


def request_hash(body: dict) -> str:
    """Fingerprint the request: equal bodies give equal hashes."""
    canonical = json.dumps(body, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode()).hexdigest()


INSERT = """
    INSERT INTO observations (idempotency_key, request_hash, station_id, signal_db)
    VALUES (%s, %s, %s, %s)
    ON CONFLICT (idempotency_key) DO NOTHING
    RETURNING id
"""
ORIGINAL = """
    SELECT id, request_hash, station_id, signal_db
    FROM observations WHERE idempotency_key = %s
"""


def record_observation(conn: psycopg.Connection, key: str, body: dict):
    """Store one observation per key; return (status, response body)."""
    digest = request_hash(body)
    with conn.transaction():
        row = conn.execute(INSERT, (key, digest, body["station_id"],
                                    body["signal_db"])).fetchone()
        if row is not None:                     # this request created it
            return 201, {"id": row[0], **body}
        original = conn.execute(ORIGINAL, (key,)).fetchone()
    obs_id, stored_hash, station_id, signal_db = original
    if stored_hash != digest:                   # same key, different request
        raise KeyReuseError(key)
    return 201, {"id": obs_id, "station_id": station_id, "signal_db": signal_db}`,
      explanation:
        "Executable with psycopg 3 against the schema above. The insert and the read of the original run in one transaction. A returned row means this request created the observation (201). No row means the key exists, so the function reads the original and compares fingerprints: a match replays the original 201 with the same ID, and a mismatch raises KeyReuseError, which the API turns into a 422.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "The guarantee covers only what commits in this database transaction. An email sent or a payment-provider call made while handling the request is not rolled back and not deduplicated by your unique constraint. Pass the idempotency key on to providers that accept one, or record the side effect in the same transaction and perform it afterwards, as Atomicity Has Boundaries: Isolation, Outboxes, and Replay Safety shows later on the trail.",
    },
    {
      type: "text",
      content:
        "6. Testing retry safety. Unit tests with a mock or an in-memory store check your logic: the matrix of new keys, retries and conflicting reuse. They cannot check the guarantee itself, because a mock has no unique index, no locks and no transactions. The same limit applies to an in-memory store guarded by a lock, like the one in the Greenhorn Warm-up: it is correct within one process, but a real API runs several processes and restarts, so only the database can arbitrate. The guarantee needs integration tests against the real database. Test the lost response directly: let the first attempt commit, discard its response and raise a timeout, then check that the retry returns the original outcome and one row exists. For concurrency, a barrier releases 20 clients together, but it only makes overlap likely; a pass does not prove the race is absent. Make the dangerous interleaving certain instead: hold the original transaction open, start a retry, and wait until PostgreSQL reports it blocked on a lock before committing.",
    },
    {
      type: "code",
      language: "python",
      code: `# Integration tests: they need a real PostgreSQL at DATABASE_URL.
import os
import threading
import time

import psycopg
import pytest

from client import submit, submit_wrong
from observations import KeyReuseError, record_observation, request_hash

URL = os.environ["DATABASE_URL"]
STATION = {"station_id": "mesa-7", "signal_db": -12}


def connect() -> psycopg.Connection:
    return psycopg.connect(URL, autocommit=True)


@pytest.fixture
def conn():
    with connect() as conn:
        conn.execute("TRUNCATE observations")
        yield conn


def rows(conn) -> int:
    return conn.execute("SELECT count(*) FROM observations").fetchone()[0]


@pytest.mark.parametrize("requests, outcome, stored", [
    ([("k1", STATION)], "created", 1),                          # new key
    ([("k1", STATION), ("k1", STATION)], "replayed", 1),        # genuine retry
    ([("k1", STATION), ("k1", {**STATION, "signal_db": -3})],
     KeyReuseError, 1),                                         # key reused
    ([("k1", STATION), ("k2", STATION)], "created", 2),         # two operations
])
def test_idempotency_matrix(conn, requests, outcome, stored):
    first = record_observation(conn, *requests[0])
    if outcome is KeyReuseError:
        with pytest.raises(KeyReuseError):
            record_observation(conn, *requests[1])
    elif len(requests) == 2:
        second = record_observation(conn, *requests[1])
        assert (second == first) == (outcome == "replayed")
    assert rows(conn) == stored


def test_lost_response_after_commit(conn):
    attempts = []

    def lossy_send(body, idempotency_key):
        response = record_observation(conn, idempotency_key, body)
        attempts.append(response)
        if len(attempts) == 1:
            raise TimeoutError("response lost after the commit")
        return response

    assert submit(lossy_send, STATION) == attempts[0]   # the original outcome
    assert rows(conn) == 1


def test_fresh_key_per_retry_writes_twice(conn):
    attempts = []

    def lossy_send(body, idempotency_key):
        attempts.append(record_observation(conn, idempotency_key, body))
        if len(attempts) == 1:
            raise TimeoutError("response lost after the commit")
        return attempts[-1]

    submit_wrong(lossy_send, STATION)
    assert rows(conn) == 2                              # the phantom POST


def test_concurrent_retries_store_one_row(conn):
    start = threading.Barrier(20)
    responses = []

    def client():
        with connect() as own:                          # one connection each
            start.wait()
            responses.append(record_observation(own, "k1", STATION))

    threads = [threading.Thread(target=client) for _ in range(20)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert rows(conn) == 1
    assert len(responses) == 20 and all(r == responses[0] for r in responses)


def test_retry_waits_for_the_original_transaction(conn):
    with connect() as original:
        original.execute("BEGIN")
        original.execute(                               # inserted, not committed
            "INSERT INTO observations (idempotency_key, request_hash,"
            " station_id, signal_db) VALUES ('k1', %s, 'mesa-7', -12)",
            (request_hash(STATION),))
        result = {}

        def retry():
            with connect() as own:
                result["pid"] = own.info.backend_pid
                result["response"] = record_observation(own, "k1", STATION)

        thread = threading.Thread(target=retry)
        thread.start()
        deadline = time.monotonic() + 5
        while True:                                 # until it blocks on the lock
            pid = result.get("pid")
            waiting = pid and conn.execute(
                "SELECT wait_event_type = 'Lock' FROM pg_stat_activity"
                " WHERE pid = %s", (pid,)).fetchone()[0]
            if waiting or time.monotonic() > deadline:
                break
            time.sleep(0.01)
        assert waiting, "the retry should wait for the uncommitted original"
        assert "response" not in result
        original.execute("COMMIT")
        thread.join(5)
    assert result["response"][1]["signal_db"] == -12    # replayed, not inserted
    assert rows(conn) == 1`,
      explanation:
        "Integration tests: run them with pytest against a real PostgreSQL at DATABASE_URL. The parametrize table is the test matrix: a new key, a genuine retry, a conflicting reuse and two different operations. test_lost_response_after_commit drops the first response after the commit; test_fresh_key_per_retry_writes_twice shows the phantom POST that a fresh key per attempt causes. The barrier test makes overlap likely; the last test makes it certain by polling pg_stat_activity until the retry waits on the uncommitted original. Replacing the atomic insert with check-then-insert fails both concurrency tests.",
    },
    {
      type: "text",
      content:
        "7. Debrief. A timeout never tells you whether a write happened, so retries are unavoidable and must be safe. Retries make transient failures survivable; Circuit Breaker Recovery stops them from hammering a dependency that is down; idempotency makes each retried write land once. The client sends one key per operation, the database's unique constraint decides atomically which request wins, a fingerprint separates genuine retries from conflicting reuse, and the original outcome is replayed from data committed with the effect. Tests run against the real database, make the race certain, and simulate the lost response.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Let the database decide. A uniqueness constraint applied atomically is the only check that concurrent retries cannot slip past; everything else, including a lookup before the insert, is a hint.",
    },
  ],
  simulationId: "sim-duplicate-writes",
  quizId: "quiz-duplicate-writes",
  tags: ["idempotency", "retries", "database", "race-conditions"],
  published: true,
});
