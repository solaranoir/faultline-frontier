import { LessonSchema } from "../../schemas/lesson";

/**
 * Daily Engineering Brief, Edition 4 (October 19, 2026). Issue #13.
 * Issue 338 split its topics into five lessons; this module is now the
 * cumulative lab that combines them. Same id and slug, so progress carries over.
 */
export const serviceBoundariesLesson = LessonSchema.parse({
  id: "lesson-service-boundaries-01",
  slug: "service-boundaries",
  title: "Correct at the Boundary: The Observation Correction Service",
  summary:
    "Build PATCH /observations/{observation_id}, the endpoint clerks use to correct a radio observation: validate the request, write it atomically and only if nothing changed, answer with the status that tells the client what to do next, and log correlated events. Then prove it with stale writers and real concurrent connections.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-observation-corrections",
  estimatedMinutes: 50,
  learningObjectives: [
    "Define a correction endpoint's request, response, persistence, conflict and failure contracts",
    "Validate an external payload, turn it into a domain value, and write it with one atomic conditional UPDATE that increments the version",
    "Distinguish validation errors, missing records, stale versions and database failures, and report each with the right status",
    "Log structured, correlated events for successful mutations, conflicts and failures, and explain why correlation IDs are not tracing",
    "Test stale writers, concurrent persistence on independent connections, rejected-write state and version increments",
  ],
  prerequisites: [
    "Two Clerks, One Ledger: Optimistic Concurrency Control",
    "Following the Signal: Distributed Tracing",
    "Terms of the Treaty: Service Contracts and Compatibility",
    "Carved in Stone: Dataclasses and Value Objects",
    "Tools of the Trade: Configured Callables and Exception Translation",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: A function can be perfectly correct while the system around it loses updates, misreads a request, or hides why something failed. The Signal Basin records office needs one endpoint that clerks use to correct radio observations that were ingested with bad signal readings. Many clerks work at once, sometimes on the same observation. Every correction must be validated, applied only to the version the clerk actually saw, reported with a status the client can act on, and traceable in the logs. This lab builds it from the five lessons before it.",
    },
    {
      type: "text",
      content:
        "50-MINUTE LAB: Build the observation correction service. (1) Accept PATCH /observations/{observation_id} with a corrected signal_db and the expected_version the clerk read. (2) Validate the request: signal_db from -200 to 50 dB, expected_version at least 1. (3) Apply the correction with one atomic conditional write that increments the version, so a stale write can never overwrite a newer one. (4) Distinguish a missing observation from a stale version, and a database failure from both. (5) Log structured events for each correction, conflict and failure, carrying the request's correlation ID. (6) Prove it with tests: a stale writer, concurrent writers on independent connections, rejected writes that change nothing, and versions that increase by exactly one. The Proving Grounds grades the same endpoint as a framework-free function. That challenge is optional and does not affect completing this lab. The exercise stands on its own: it doesn't need the Signal Processing Pipeline lab.",
    },
    {
      type: "text",
      content:
        "1. The contract. Write it down before writing code. Request: PATCH /observations/{observation_id}, where the path id is a positive integer, with a JSON body {\"signal_db\": number, \"expected_version\": integer}, and an optional X-Request-ID header. Other body fields are ignored. Persistence: the table observations(id, signal_db, version), where every successful correction sets signal_db and adds exactly 1 to version. Responses, each carrying request_id: 200 with {id, signal_db, version}, the new state; 422 with the list of invalid fields, when nothing was written; 404 when the observation does not exist; 409 with current_version, when the observation exists at another version and nothing was written; and 503 when the database could not perform the write, such as a lock timeout, with no internal details. A client can act on every one of these: fix the request, stop, re-read and decide, or retry later.",
    },
    {
      type: "text",
      content:
        "2. The architecture. Five steps, each from one of the preceding lessons. Validate the payload at the boundary, being strict about the two fields you use and ignoring others (Terms of the Treaty). Turn it into a domain value, a frozen dataclass with the observation id, the signal and the expected version, so the rest of the code never sees unvalidated data (Carved in Stone). Write it with one conditional UPDATE and classify a refused write only afterwards (Two Clerks, One Ledger). Translate exceptions narrowly: a version conflict to 409, a missing row to 404, sqlite3.OperationalError to 503, and let everything else surface as a bug (Tools of the Trade). Record events with the request's correlation ID, and if the service is traced, its trace context (Following the Signal). Use partial application or extra classes only where they make this structure clearer; the endpoint is small, and the architecture should stay visible.",
    },
    {
      type: "text",
      content:
        "3. Persistence: one statement decides. The write is UPDATE observations SET signal_db = ?, version = version + 1 WHERE id = ? AND version = ?, inside a transaction that commits on success and rolls back on any error. One affected row means the correction is applied and the new version is expected_version + 1. Zero rows means it was refused, and only then does a SELECT decide between 404 (no row) and 409 (the row's current version). Never check the version first and write afterwards: two clerks could both pass the check. A lock timeout raises sqlite3.OperationalError before the condition is ever evaluated, so it is neither a conflict nor a missing record. Report it as 503 and make sure the transaction was rolled back, so the connection is clean for the next request.",
    },
    {
      type: "text",
      content:
        "4. Correlation and events. Take the request ID from X-Request-ID (headers are case-insensitive) or generate one, return it in every response body and in an X-Request-ID response header, and put it in every event. Log an event only for something that happened. observation.corrected goes after the commit, with the new version; a success event logged before the write would remain even if the write then failed. observation.conflict records both the expected and the current version, which is exactly what an investigator needs to reconstruct two clerks' collision. observation.failed records the exception's class name, while the full traceback goes to the error log. Emit events as structured records, such as one JSON object per line, not as prose, so they can be searched by request ID and counted by type.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Logging a correlation ID is not distributed tracing. It joins one request's log lines; it records no spans, durations or parents. If the service is traced, add the trace ID to each event as well, so logs and traces can be cross-referenced.",
    },
    {
      type: "text",
      content:
        "5. Wiring it to FastAPI. Keep the endpoint's logic in a plain function, handle_patch(conn, observation_id, body, headers, log), that returns (status, body). The framework route only opens a connection, calls it and builds the response. The logic can then be tested without a web server, and the Proving Grounds can grade it in a sandbox that has no FastAPI installed. The route below declares the body as Any, so the handler, not FastAPI, decides what is valid and lists every bad field. It is a plain def, so FastAPI runs it in a worker thread and the blocking SQLite call does not stall the event loop.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
from typing import Any

from fastapi import Body, FastAPI, Request
from fastapi.responses import JSONResponse

from corrections import handle_patch     # the framework-free handler you write

DB_PATH = "observations.db"
app = FastAPI()
events: list[dict[str, Any]] = []        # stands in for a structured logger


@app.patch("/observations/{observation_id}")
def correct(observation_id: str, request: Request, body: Any = Body(default=None)) -> JSONResponse:
    conn = sqlite3.connect(DB_PATH, timeout=5)   # one connection per request
    try:
        status, payload = handle_patch(conn, observation_id, body, request.headers, events)
    finally:
        conn.close()
    return JSONResponse(payload, status_code=status, headers={"X-Request-ID": payload["request_id"]})`,
      explanation:
        "Executable with FastAPI installed, once corrections.py exists and the observations table has been created. A body that is not valid JSON at all never reaches the handler: FastAPI rejects it with its own 422. A production service would pool connections and send events to a logger instead of a list.",
    },
    {
      type: "text",
      content:
        "6. The tests that matter. Four properties are central, and each needs a test that creates the condition instead of hoping for it. A stale writer: two corrections from the same version, where the second gets 409 and the stored value is still the first one's. Rejected writes change nothing: after every 409, 404, 422 or 503, the row is exactly as before. Versions increase by exactly one per successful correction. And concurrent persistence: several requests, each with its own connection to a real database file, released together, with exactly one success. Run the concurrent test on a file, not an in-memory dict, because only a real database has the atomic conditional write you are testing.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import threading
from contextlib import closing

import pytest

from corrections import handle_patch

SCHEMA = "CREATE TABLE observations (id INTEGER PRIMARY KEY, signal_db REAL NOT NULL, version INTEGER NOT NULL)"


@pytest.fixture
def db_path(tmp_path):
    path = tmp_path / "observations.db"
    with closing(sqlite3.connect(path)) as setup:
        setup.execute(SCHEMA)
        setup.execute("INSERT INTO observations VALUES (42, -15.0, 3)")
        setup.commit()
    return path


@pytest.fixture
def conn(db_path):
    connection = sqlite3.connect(db_path, timeout=5)
    yield connection
    connection.close()


def stored(db_path):
    with closing(sqlite3.connect(db_path)) as check:
        return check.execute("SELECT signal_db, version FROM observations WHERE id = 42").fetchone()


def test_stale_writer_is_rejected_and_changes_nothing(conn, db_path):
    log = []
    first = handle_patch(conn, "42", {"signal_db": -12.0, "expected_version": 3}, {"X-Request-ID": "a"}, log)
    second = handle_patch(conn, "42", {"signal_db": -14.0, "expected_version": 3}, {"X-Request-ID": "b"}, log)
    assert first[0] == 200 and first[1]["version"] == 4
    assert second[0] == 409 and second[1]["current_version"] == 4
    assert stored(db_path) == (-12.0, 4)                       # the rejected write left no trace
    assert [e["event"] for e in log] == ["observation.corrected", "observation.conflict"]


def test_versions_increment_by_one(conn, db_path):
    version = 3
    for value in (-12.0, -11.0, -10.0):
        status, body = handle_patch(conn, "42", {"signal_db": value, "expected_version": version}, {}, [])
        assert status == 200 and body["version"] == version + 1
        version = body["version"]
    assert stored(db_path) == (-10.0, 6)


def test_concurrent_corrections_have_one_winner(db_path):
    start, results = threading.Barrier(6), []

    def clerk(value):
        with closing(sqlite3.connect(db_path, timeout=5)) as connection:   # one connection per request
            start.wait()
            results.append(handle_patch(connection, "42", {"signal_db": value, "expected_version": 3}, {}, []))

    threads = [threading.Thread(target=clerk, args=(-float(n),)) for n in range(1, 7)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert sorted(status for status, _ in results) == [200, 409, 409, 409, 409, 409]
    winner = next(body for status, body in results if status == 200)
    assert stored(db_path) == (winner["signal_db"], 4)`,
      explanation:
        "Executable with pytest once handle_patch is written in corrections.py. Add the cases from the contract as well: 404 for a missing observation, 422 with every bad field, and 503 while another connection holds the write lock (BEGIN IMMEDIATE with a short timeout on yours), each checking that the row did not change.",
    },
    {
      type: "text",
      content:
        "7. Optional extensions. Two pieces of the earlier lessons are deliberately left out of the required lab, because they need infrastructure the course doesn't provide. Tracing: extract traceparent from the request, start a server span for the correction, wrap the database write in a child span, and add the trace ID to every event, then check in a test that the span's parent is the caller's span. Contract verification: if corrections ever cite a reading from the outside solar data provider, validate that reading against your model in a nightly job that calls the provider's sandbox, so a provider change is caught before production rather than by a clerk.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: How would you prevent two workers from overwriting the same database record? Pessimistic locking locks before modifying (SELECT ... FOR UPDATE) and suits high-contention updates. Optimistic concurrency compares versions when writing and suits low-contention updates. Atomic database operations make the change in one indivisible statement (balance = balance - 10, or a conditional UPDATE) and suit counters and conditional updates. Enforce correctness where the shared state is stored, not only in application checks.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Correctness at a service boundary is more valuable than correctness inside an isolated function. A function can work perfectly while the surrounding system loses updates, misinterprets responses, or obscures failures.",
    },
  ],
  simulationId: "sim-service-boundaries-01",
  quizId: "quiz-service-boundaries-01",
  tags: ["optimistic-concurrency", "api-design", "fastapi", "logging", "testing", "lab"],
  published: true,
  version: 2,
});
