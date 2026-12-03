import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 4 (October 19, 2026). Issue #13. */
export const serviceBoundariesLesson = LessonSchema.parse({
  id: "lesson-service-boundaries-01",
  slug: "service-boundaries",
  title: "Correct at the Boundary: Lost Updates, Traces, and Contracts",
  summary:
    "October 19 engineering lab: optimistic concurrency with 409 Conflict, distributed tracing, contract tests, dataclasses, functools.partial, and exception chaining.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 55,
  learningObjectives: [
    "Prevent lost updates with a version check in the UPDATE itself and report conflicts as 409",
    "Explain how trace IDs, span IDs, and correlation IDs relate, and test their propagation",
    "Catch provider schema changes with contract tests built on Pydantic models",
    "Model value objects with frozen, slotted dataclasses and know what they do not validate",
    "Preconfigure functions with functools.partial",
    "Translate low-level errors with raise ... from ... while keeping the original cause",
  ],
  prerequisites: [
    "The Stale Marshal: Race Conditions at the Frontier",
    "Duplicate Writes: The Phantom POST",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: A function can be perfectly correct while the system around it loses updates, misreads a provider's response, or hides why something failed. Today's tools all work at service boundaries: between concurrent writers, between services, and between layers of your own code.",
    },

    // 1. OCC
    {
      type: "text",
      content:
        "1. Optimistic concurrency control (OCC). Instead of locking a record before changing it, each writer says which version it read, and the write succeeds only if the record is still at that version. Two clients read account 42 at version 3 and both try to update it: the first succeeds and moves it to version 4; the second matches zero rows because version 3 no longer exists.",
    },
    {
      type: "code",
      language: "sql",
      code: `UPDATE accounts
SET balance = 500, version = version + 1
WHERE id = 42 AND version = 3;
-- 1 row updated: you won.  0 rows: someone else changed it first.`,
      explanation:
        "The check and the write are one atomic statement, so there is no window between them. A separate SELECT-then-UPDATE in application code would reopen the race.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3

class ConcurrencyConflict(Exception):
    pass

def update_balance(db: sqlite3.Connection, account_id: int,
                   balance: int, expected_version: int) -> int:
    with db:  # one transaction
        cursor = db.execute(
            "UPDATE accounts SET balance = ?, version = version + 1 "
            "WHERE id = ? AND version = ?",
            (balance, account_id, expected_version),
        )
    if cursor.rowcount == 0:
        raise ConcurrencyConflict(f"account {account_id} is not at version {expected_version}")
    return expected_version + 1

def test_exactly_one_stale_writer_wins():
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INT, version INT)")
    db.execute("INSERT INTO accounts VALUES (42, 100, 3)")

    assert update_balance(db, 42, 500, expected_version=3) == 4
    try:
        update_balance(db, 42, 900, expected_version=3)   # same stale version
        raise AssertionError("second writer should conflict")
    except ConcurrencyConflict:
        pass
    assert db.execute("SELECT balance, version FROM accounts").fetchone() == (500, 4)`,
      explanation:
        "Check rowcount to tell success from conflict. An API maps the conflict to HTTP 409 Conflict so the client can re-read and decide what to do. Zero rows can also mean the record does not exist; check for that separately and return 404.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Optimistic concurrency fits when conflicting writes are uncommon: nobody waits on locks, and the occasional loser retries. Under heavy contention, so many writers lose and retry that locking or a single atomic update (balance = balance - 10) works better.",
    },

    // 2. Tracing
    {
      type: "text",
      content:
        "2. Distributed tracing. A correlation ID ties together log lines from one request. A trace goes further: it records each operation as a span with a start, a duration, and a parent, so you can rebuild the whole path. For POST /predict: API Gateway 12 ms, then Propagation Service 85 ms, inside which Solar Data API takes 60 ms, then PostgreSQL 18 ms. The trace shows that most of the propagation service's time is actually spent waiting on the Solar Data API.",
    },
    {
      type: "code",
      language: "python",
      code: `import secrets

def new_traceparent() -> str:
    # W3C Trace Context: version-traceid(32 hex)-spanid(16 hex)-flags
    return f"00-{secrets.token_hex(16)}-{secrets.token_hex(8)}-01"

def child_traceparent(incoming: str) -> str:
    version, trace_id, _parent_span, flags = incoming.split("-")
    return f"{version}-{trace_id}-{secrets.token_hex(8)}-{flags}"

def test_downstream_keeps_trace_id_with_new_span():
    upstream = new_traceparent()
    downstream = child_traceparent(upstream)

    assert downstream.split("-")[1] == upstream.split("-")[1]   # same trace
    assert downstream.split("-")[2] != upstream.split("-")[2]   # its own span`,
      explanation:
        "In production, OpenTelemetry generates and propagates the traceparent header for you. The test idea is the same either way: send a request through two services and check that the downstream service has the same trace ID but its own span ID.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Correlation IDs connect logs. Distributed traces reconstruct the execution path. Keep the current trace and request IDs in a ContextVar (see ContextVars: Trace the Outlaws) so every log line carries them without passing them through every function.",
    },

    // 3. Contract testing
    {
      type: "text",
      content:
        "3. Contract testing. Independently deployed services must agree on their interface. Your backend expects a solar data service to return a timestamp and kp_index; the provider renames kp_index to kp, and your integration breaks in production. A contract test catches that before deployment, without a full end-to-end environment.",
    },
    {
      type: "code",
      language: "python",
      code: `from datetime import datetime
import pytest
from pydantic import BaseModel, ConfigDict, ValidationError

class SolarReading(BaseModel):
    model_config = ConfigDict(extra="forbid")
    timestamp: datetime
    kp_index: float

def test_provider_matches_our_contract(recorded_provider_response):
    SolarReading.model_validate(recorded_provider_response)

def test_renamed_field_breaks_the_contract():
    with pytest.raises(ValidationError):
        SolarReading.model_validate({"timestamp": "2026-10-19T12:00:00Z", "kp": 4.0})`,
      explanation:
        "Validate recorded or sandboxed provider responses against the model your code relies on. For stronger guarantees, consumer-driven contract tests (for example with Pact) let the provider run your expectations against its own implementation before it ships.",
    },

    // 4. dataclasses
    {
      type: "text",
      content:
        "4. dataclasses. @dataclass generates __init__, __repr__, and __eq__ from annotated fields. frozen=True blocks ordinary attribute assignment, which makes a good value object; slots=True avoids a per-instance __dict__, saving memory when you create many instances.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import FrozenInstanceError, dataclass
import pytest

@dataclass(frozen=True, slots=True)
class RadioObservation:
    frequency_mhz: float
    signal_db: float
    receiver: str

def test_value_semantics():
    a = RadioObservation(14.074, -12.5, "KK7QEA")
    b = RadioObservation(14.074, -12.5, "KK7QEA")
    assert a == b                         # equality by value

    with pytest.raises(FrozenInstanceError):
        a.signal_db = -3.0                # frozen

    RadioObservation("fast", None, 42)    # no error: types are not checked`,
      explanation:
        "The last line is the important distinction: dataclasses structure data but do not validate it at runtime. Use Pydantic for untrusted external payloads, then convert to a dataclass inside your domain if you like.",
    },

    // 5. partial
    {
      type: "text",
      content:
        "5. functools.partial. partial() returns a new callable with some arguments already filled in. It separates reusable behavior from configuration without writing wrapper functions.",
    },
    {
      type: "code",
      language: "python",
      code: `from functools import partial

def signal_loss(frequency: float, distance: float, environment_factor: float) -> float:
    return frequency * distance * environment_factor   # illustrative, not physics

urban_loss = partial(signal_loss, environment_factor=1.5)
rural_loss = partial(signal_loss, environment_factor=1.1)

def test_configured_callables():
    assert urban_loss(14.2, 100) == signal_loss(14.2, 100, 1.5)
    assert urban_loss.keywords == {"environment_factor": 1.5}
    assert rural_loss.func is signal_loss`,
      explanation:
        "Test the underlying function on its own, then check that each configured callable supplies the intended arguments. A partial exposes them as .func, .args, and .keywords.",
    },

    // 6. Exception chaining
    {
      type: "text",
      content:
        "6. Exception chaining. raise NewError(...) from original keeps the low-level cause attached as __cause__ while callers get an error that makes sense at their level. Tracebacks show both, joined by \"The above exception was the direct cause of the following exception\".",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

class DataProviderError(Exception):
    pass

def fetch_solar_data():
    try:
        raise ConnectionError("Connection refused")
    except ConnectionError as exc:
        raise DataProviderError("Unable to retrieve solar observations") from exc

def test_provider_error_keeps_its_cause():
    with pytest.raises(DataProviderError) as exc_info:
        fetch_solar_data()
    assert isinstance(exc_info.value.__cause__, ConnectionError)`,
      explanation:
        "Translate HTTP, database, and parsing errors into service-level exceptions without throwing away the technical cause. Use raise ... from None only when the cause would genuinely mislead.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: Build a versioned observation API for correcting previously ingested radio observations. The endpoint (1) accepts an observation ID, a corrected signal strength, and the expected version; (2) uses optimistic concurrency to prevent lost updates; (3) returns 409 Conflict when the version is stale; (4) logs a correlation ID in structured logs; (5) validates the request with a Pydantic model.",
    },
    {
      type: "code",
      language: "python",
      code: `from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

app = FastAPI()

class Correction(BaseModel):
    signal_db: float = Field(ge=-200, le=50)
    expected_version: int = Field(ge=1)

@app.patch("/observations/{observation_id}")
def correct(observation_id: int, body: Correction,
            x_request_id: str = Header(default="-")):
    # TODO: one conditional UPDATE ... WHERE id = ? AND version = ?
    # TODO: 0 rows -> 404 if the observation is missing, else 409
    # TODO: log {"event": "observation.corrected", "request_id": x_request_id, ...}
    raise HTTPException(status_code=501)`,
      explanation:
        "Bonus: write a pytest test where two corrections use the same expected version. Exactly one must succeed, the other must get 409, and the stored value must be the winner's. Use a database with atomic conditional updates (SQLite works); an in-memory dict will not reproduce a real race.",
    },

    // Interview and principle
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
  tags: [
    "optimistic-concurrency",
    "tracing",
    "contract-testing",
    "dataclasses",
    "functools",
    "exceptions",
    "fastapi",
  ],
  published: true,
  version: 1,
});
