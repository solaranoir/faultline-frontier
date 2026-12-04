import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 11 (October 26, 2026). Issue #20. */
export const poisonMessagesAndSheddingLesson = LessonSchema.parse({
  id: "lesson-poison-messages-and-shedding-01",
  slug: "poison-messages-and-shedding",
  title: "A Controlled Outcome for Every Message: Rebalancing, Poison Messages, and Load Shedding",
  summary:
    "October 26 engineering lab: consumer-group rebalancing, poison messages and dead-letter queues, load shedding, ExceptionGroup classification, itertools.batched, and monkeypatch.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 55,
  learningObjectives: [
    "Commit consumer offsets only after the write, and make reprocessing after a rebalance harmless",
    "Classify failures as permanent or transient, quarantine poison messages, and bound retries",
    "Shed load with an explicit admission limit instead of an unbounded wait",
    "Handle a batch's failures by type with except* without losing which record failed",
    "Chunk work with itertools.batched and test empty, single, and partial batches",
    "Control environment variables and clocks in tests with monkeypatch",
  ],
  prerequisites: [
    "Accepting Work Isn't Finishing It: Breakers, Backpressure, and Concurrent Failures",
    "Atomicity Has Boundaries: Isolation, Outboxes, and Replay Safety",
    "Duplicate Writes: The Phantom POST",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Work gets interrupted when a consumer crashes, some of it fails every time it is tried, and sometimes it arrives faster than the system can finish it. A reliable backend does not need every operation to succeed on the first attempt. It needs every operation to end in a controlled, observable outcome: processed, retried within a bound, quarantined, or rejected with a clear status.",
    },

    // 1. Rebalancing
    {
      type: "text",
      content:
        "1. Consumer-group rebalancing. In a partitioned broker such as Apache Kafka, a consumer group splits partitions among its members. When a consumer joins, leaves, or crashes, the group rebalances and partitions move. Three consumers share six partitions; one crashes; the other two take over its partitions starting from the last committed offset. If the crashed consumer had written an observation but not yet committed the offset, its replacement processes that message again.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import pytest

class Crash(Exception):
    pass

class Partition:
    def __init__(self, messages: list[dict]):
        self.messages = messages
        self.committed = 0                         # next offset to read

def consume(partition: Partition, db: sqlite3.Connection, crash_after_write_at: int | None = None):
    for offset in range(partition.committed, len(partition.messages)):
        message = partition.messages[offset]
        with db:
            db.execute("INSERT INTO observations (id, callsign) VALUES (?, ?) "
                       "ON CONFLICT (id) DO NOTHING", (message["id"], message["callsign"]))
        if offset == crash_after_write_at:
            raise Crash("consumer died before committing its offset")
        partition.committed = offset + 1           # commit only after the write succeeded

def test_replacement_consumer_reprocesses_without_duplicates():
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE observations (id TEXT PRIMARY KEY, callsign TEXT)")
    partition = Partition([{"id": f"obs-{i}", "callsign": "KK7QEA"} for i in range(5)])

    with pytest.raises(Crash):
        consume(partition, db, crash_after_write_at=2)     # consumer A
    assert partition.committed == 2                         # obs-2 written, not committed

    consume(partition, db)                                  # consumer B after the rebalance

    assert db.execute("SELECT count(*) FROM observations").fetchone() == (5,)
    assert partition.committed == 5`,
      explanation:
        "The test crashes at the most dangerous point, after the database write and before the offset commit, then lets a replacement consumer resume from the committed offset. ON CONFLICT (id) DO NOTHING makes the replay harmless; without the unique observation ID, obs-2 would be stored twice. This is the same at-least-once reasoning as the outbox consumer in Atomicity Has Boundaries.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Rebalancing is normal, not exceptional: it happens on every deploy and every autoscaling event. Commit offsets after the effect is durable, and make the effect idempotent. Committing before the write would lose the message on a crash instead of duplicating it.",
    },

    // 2. Poison messages
    {
      type: "text",
      content:
        "2. Poison messages and dead-letter queues. A poison message fails every time: frequency_mhz is \"not-a-number\", and no number of retries will fix it. If the consumer keeps retrying, one message blocks the whole partition. Classify the failure first. Permanent failures (validation errors, unsupported versions) go to a dead-letter queue or quarantine table with the original payload and the reason. Transient failures (database unavailable, timeouts) get a bounded number of retries.",
    },
    {
      type: "code",
      language: "python",
      code: `from datetime import datetime
import pytest
from pydantic import BaseModel, ValidationError

class Observation(BaseModel):
    callsign: str
    frequency_mhz: float
    timestamp: datetime

class TransientError(Exception):
    pass

def handle(message: dict, store, quarantine: list, max_attempts: int = 3) -> str:
    try:
        observation = Observation.model_validate(message)
    except ValidationError as exc:                       # permanent: never retry
        quarantine.append({"payload": message, "errors": exc.errors(include_url=False)})
        return "quarantined"                             # ack only after this write succeeded
    for attempt in range(1, max_attempts + 1):
        try:
            store(observation)
            return "processed"
        except TransientError:
            if attempt == max_attempts:
                raise                                    # leave unacked; redelivery or DLQ later

GOOD = {"callsign": "KK7QEA", "frequency_mhz": 14.074, "timestamp": "2026-10-26T12:00:00Z"}
POISON = {**GOOD, "frequency_mhz": "not-a-number"}

def test_poison_is_quarantined_and_the_rest_flow():
    stored, quarantine = [], []
    outcomes = [handle(m, stored.append, quarantine) for m in (GOOD, POISON, GOOD)]

    assert outcomes == ["processed", "quarantined", "processed"]
    assert len(stored) == 2
    assert quarantine[0]["payload"] == POISON                       # original preserved
    assert quarantine[0]["errors"][0]["loc"] == ("frequency_mhz",)  # and why

def test_transient_failures_are_retried_a_bounded_number_of_times():
    calls = []
    def flaky_store(observation):
        calls.append(observation)
        if len(calls) < 3:
            raise TransientError("database unavailable")

    assert handle(GOOD, flaky_store, []) == "processed"
    assert len(calls) == 3

    def always_down(observation):
        raise TransientError("database unavailable")

    with pytest.raises(TransientError):               # gives up after 3 attempts
        handle(GOOD, always_down, [])`,
      explanation:
        "The order of operations matters: the message is acknowledged only after the quarantine write succeeds, so a crash in between causes redelivery, not loss. The quarantine record keeps both the untouched payload and Pydantic's structured errors, which is what someone fixing the producer needs. When transient retries are exhausted the error propagates and the message stays unacknowledged; a real pipeline then backs off or dead-letters it after a delivery-count limit.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Retrying a permanently invalid message does not make it valid. It only burns capacity and delays every message behind it.",
    },

    // 3. Load shedding
    {
      type: "text",
      content:
        "3. Load shedding. Backpressure (Accepting Work Isn't Finishing It) slows producers down. Load shedding refuses excess work at the door. A FastAPI service handles 100 concurrent requests well and becomes unstable above 150, so it admits up to 100 and answers the rest immediately with 503 Service Unavailable. Rejecting some requests quickly keeps latency acceptable for the ones it accepts.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

class LoadShedder:
    def __init__(self, limit: int):
        self.limit = limit
        self.active = 0
        self.peak = 0

    async def handle(self, work) -> int:
        if self.active >= self.limit:
            return 503                              # reject now instead of queueing
        self.active += 1                            # no await between check and increment
        self.peak = max(self.peak, self.active)
        try:
            await work()
            return 200
        finally:
            self.active -= 1

def test_200_requests_against_a_limit_of_100():
    async def scenario():
        shedder = LoadShedder(limit=100)
        release = asyncio.Event()

        async def work():
            await release.wait()                    # hold every accepted request open

        requests = [asyncio.create_task(shedder.handle(work)) for _ in range(200)]
        await asyncio.sleep(0)                      # let all 200 arrive
        release.set()
        return await asyncio.gather(*requests), shedder

    statuses, shedder = asyncio.run(scenario())
    assert statuses.count(200) == 100
    assert statuses.count(503) == 100
    assert shedder.peak == 100 and shedder.active == 0`,
      explanation:
        "An Event holds every admitted request open, so all 200 arrive while 100 are in flight: exactly 100 succeed, 100 are shed, and the peak never exceeds the limit. The check and the increment have no await between them, so on one event loop no other request can slip in between. In FastAPI this logic belongs in a middleware or dependency, returning 503 with a Retry-After header.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "An asyncio.Semaphore that requests wait on is not load shedding: it queues excess work without limit, and waiting requests time out anyway. Shedding needs an explicit admission policy that rejects. The counter here is per process; across several processes or servers, each instance needs its own limit or a shared one.",
    },

    // 4. ExceptionGroup
    {
      type: "text",
      content:
        "4. ExceptionGroup for batch failures. A batch can fail in several ways at once: one record has an invalid frequency, another hits a database outage. Raising an ExceptionGroup keeps every failure, and except* lets the caller handle each type separately: quarantine the invalid records, retry the infrastructure failures. Accepting Work Isn't Finishing It introduced except* for concurrent tasks; here it classifies a batch.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

def ingest(record: dict) -> None:
    if record["frequency_mhz"] <= 0:
        raise ValueError("invalid frequency")
    if record.get("db_down"):
        raise ConnectionError("database unavailable")
    if record.get("bug"):
        raise KeyError("unexpected")

def process_batch(records: list[dict]) -> None:
    errors = []
    for record in records:
        try:
            ingest(record)
        except Exception as exc:
            exc.add_note(f"record_id={record['id']}")   # keep the link to the input
            errors.append(exc)
    if errors:
        raise ExceptionGroup("batch had failures", errors)

def classify(records: list[dict]) -> tuple[list[str], list[str]]:
    quarantine, retry = [], []
    try:
        process_batch(records)
    except* ValueError as group:
        quarantine = [e.__notes__[0] for e in group.exceptions]
    except* ConnectionError as group:
        retry = [e.__notes__[0] for e in group.exceptions]
    return quarantine, retry

def test_each_failure_is_classified_with_its_record():
    records = [{"id": 1, "frequency_mhz": 14.0},
               {"id": 2, "frequency_mhz": -1.0},
               {"id": 3, "frequency_mhz": 7.0, "db_down": True}]
    assert classify(records) == (["record_id=2"], ["record_id=3"])

def test_unhandled_types_stay_visible():
    with pytest.raises(ExceptionGroup) as info:
        classify([{"id": 4, "frequency_mhz": 1.0, "bug": True}])
    assert info.group_contains(KeyError)`,
      explanation:
        "An ExceptionGroup does not know which input caused which exception, so add_note() attaches the record ID as each failure is collected. The second test checks the safety property: a failure type nobody handles (KeyError, a real bug) is re-raised in an ExceptionGroup rather than disappearing.",
    },

    // 5. batched
    {
      type: "text",
      content:
        "5. itertools.batched. Added in Python 3.12, batched(iterable, n) yields tuples of n items, with a shorter final tuple if the items do not divide evenly. batched(range(10), 3) gives (0, 1, 2), (3, 4, 5), (6, 7, 8), (9,). It suits grouping observations into bulk inserts or outbound API calls.",
    },
    {
      type: "code",
      language: "python",
      code: `from itertools import batched, chain
import pytest

@pytest.mark.parametrize("count, expected_sizes", [
    (0, []),
    (1, [1]),
    (7, [3, 3, 1]),                                 # final partial batch
])
def test_every_record_exactly_once(count, expected_sizes):
    records = list(range(count))
    batches = list(batched(records, 3))

    assert [len(b) for b in batches] == expected_sizes
    assert list(chain.from_iterable(batches)) == records`,
      explanation:
        "Test zero, one, and seven records with a batch size of three, and check that every record appears exactly once across the batches. Python 3.13 added batched(..., strict=True), which raises if the final batch is short; in 3.12 the partial batch is always allowed, so handle it.",
    },

    // 6. monkeypatch
    {
      type: "text",
      content:
        "6. pytest monkeypatch. The monkeypatch fixture temporarily changes environment variables, attributes, and dictionary entries, and undoes every change after the test, even if it fails. That makes configuration-dependent behavior and time-dependent code deterministic without leaking state into other tests.",
    },
    {
      type: "code",
      language: "python",
      code: `import os
import time

def get_retry_limit() -> int:
    return int(os.getenv("RETRY_LIMIT", "3"))

def is_stale(observed_at: float, max_age_seconds: float = 300) -> bool:
    return time.time() - observed_at > max_age_seconds

def test_retry_limit_from_environment(monkeypatch):
    monkeypatch.setenv("RETRY_LIMIT", "5")
    assert get_retry_limit() == 5
    monkeypatch.delenv("RETRY_LIMIT")
    assert get_retry_limit() == 3

def test_staleness_with_a_frozen_clock(monkeypatch):
    monkeypatch.setattr(time, "time", lambda: 1_000.0)    # restored after the test
    assert is_stale(observed_at=600.0)
    assert not is_stale(observed_at=800.0)`,
      explanation:
        "monkeypatch.setattr(time, \"time\", ...) works here because is_stale() looks up time.time through the time module at call time. If the module had done from time import time, you would patch that module's own name instead, the same rule as mock.patch in Recovery Is the Normal Path. Prefer an injected clock when you control the code.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: Build a poison-message-tolerant ingestion worker. (1) Validate each observation with Pydantic. (2) Process valid observations in batches of five. (3) Send invalid observations to an in-memory quarantine. (4) Retry transient database failures twice. (5) Preserve the original observation and the error reason. (6) Keep processing valid observations after invalid ones. Tests: all observations valid, every one processed; one invalid frequency, that record quarantined and the others processed; database temporarily unavailable, the worker retries and eventually succeeds.",
    },
    {
      type: "code",
      language: "python",
      code: `from datetime import datetime
from itertools import batched
from pydantic import BaseModel

class Observation(BaseModel):
    observation_id: str
    callsign: str
    frequency_mhz: float
    timestamp: datetime

class TransientError(Exception):
    pass

class Worker:
    def __init__(self, store_batch, retries: int = 2):
        self.store_batch = store_batch        # injected: a fake in tests
        self.retries = retries
        self.quarantine: list[dict] = []

    def run(self, messages: list[dict]) -> int:
        ...  # TODO: validate; quarantine invalid; store valid ones in batched(..., 5)
             #       with up to self.retries retries on TransientError; return stored count

def test_all_valid_are_processed(): ...
def test_invalid_frequency_is_quarantined_and_others_processed(): ...
def test_temporary_database_outage_is_retried(): ...`,
      explanation:
        "Bonus: simulate a crash after a successful batch write but before the worker records completion, then replay the batch. Use observation_id as a unique key with an atomic insert (ON CONFLICT DO NOTHING) so the replay creates no duplicates.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: How would you design a message consumer that recovers from crashes without losing or duplicating business operations? Use at-least-once delivery with idempotent processing. Give each message a stable identifier and enforce uniqueness in the database. Commit the consumer offset only after the database transaction succeeds. Retry transient failures a bounded number of times with backoff, and send permanently invalid messages to a dead-letter queue. Test crashes at the critical boundaries, especially after persistence but before acknowledgment. The point to emphasize: exactly-once business effects are achievable for specific operations even when the messaging system delivers messages more than once.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Reliable systems do not require every operation to succeed on its first attempt. They require every operation to reach a controlled, observable outcome. In practice: failures are classifiable, retries are bounded, processing is idempotent, and recovery is testable.",
    },
  ],
  simulationId: "sim-poison-messages-and-shedding-01",
  quizId: "quiz-poison-messages-and-shedding-01",
  tags: [
    "messaging",
    "consumer-groups",
    "dead-letter-queue",
    "load-shedding",
    "exception-groups",
    "itertools",
    "pytest",
  ],
  published: true,
  version: 1,
});
