import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 12 (October 27, 2026). Issue #21. */
export const retriesAndShutdownLesson = LessonSchema.parse({
  id: "lesson-retries-and-shutdown-01",
  slug: "retries-and-shutdown",
  title: "The Success Nobody Heard About: Expiring Keys, Retry Storms, and Graceful Shutdown",
  summary:
    "October 27 engineering lab: idempotency-key expiry vs durable uniqueness, full jitter and Retry-After, graceful shutdown, asyncio.shield, deque, and Hypothesis state machines.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 55,
  learningObjectives: [
    "Explain why an expiring idempotency cache needs a durable business constraint behind it",
    "Spread synchronized retries with exponential backoff and full jitter, and honor Retry-After",
    "Shut a worker down on SIGTERM without losing or duplicating work",
    "Keep work running after the caller is cancelled with asyncio.shield, and know its limits",
    "Use deque for O(1) FIFO and bounded sliding windows",
    "Test operation sequences with Hypothesis rule-based state machines",
  ],
  prerequisites: [
    "Duplicate Writes: The Phantom POST",
    "When Everything Works Until It Doesn't",
    "A Controlled Outcome for Every Message: Rebalancing, Poison Messages, and Load Shedding",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The hardest failure to handle is not the request that failed. It is the request that succeeded while the client never found out: the commit landed, the response was lost, and the client retries. Today's lab is about operations that may run again later, all at once, or partway through a shutdown.",
    },

    // 1. Idempotency-key expiry
    {
      type: "text",
      content:
        "1. Idempotency-key expiration. Duplicate Writes: The Phantom POST stored idempotency keys so a retried request returns the stored result instead of charging twice. Those keys usually expire (24 hours is common) to keep the store small. A client that retries a successful payment after 25 hours finds no key and the payment runs again, unless something durable says it already happened.",
    },
    {
      type: "code",
      language: "python",
      code: `import hashlib
import json
import sqlite3
import pytest

class KeyReusedWithDifferentPayload(Exception):
    pass

class IdempotencyCache:
    def __init__(self, clock, ttl_seconds: float):
        self.clock, self.ttl = clock, ttl_seconds
        self.entries: dict[str, tuple[float, str, str]] = {}   # key -> (expires, fingerprint, result)

    def lookup(self, key: str, fingerprint: str) -> str | None:
        entry = self.entries.get(key)
        if entry is None or entry[0] <= self.clock():
            return None                                         # unknown or expired
        if entry[1] != fingerprint:
            raise KeyReusedWithDifferentPayload(key)
        return entry[2]

    def save(self, key: str, fingerprint: str, result: str) -> None:
        self.entries[key] = (self.clock() + self.ttl, fingerprint, result)

def pay(db, cache, key: str, payment: dict) -> str:
    fingerprint = hashlib.sha256(json.dumps(payment, sort_keys=True).encode()).hexdigest()
    if (cached := cache.lookup(key, fingerprint)) is not None:
        return cached
    try:
        with db:   # durable business rule: one row per payment_id, forever
            db.execute("INSERT INTO payments (payment_id, amount) VALUES (?, ?)",
                       (payment["payment_id"], payment["amount"]))
        result = "charged"
    except sqlite3.IntegrityError:
        result = "already_charged"
    cache.save(key, fingerprint, result)
    return result

HOUR = 3600.0

@pytest.fixture
def setup():
    now = [0.0]
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE payments (payment_id TEXT PRIMARY KEY, amount INT)")
    return now, db, IdempotencyCache(clock=lambda: now[0], ttl_seconds=24 * HOUR)

def test_retry_after_the_key_expired_still_charges_once(setup):
    now, db, cache = setup
    payment = {"payment_id": "pay_789", "amount": 4200}
    assert pay(db, cache, "key-1", payment) == "charged"

    now[0] += 25 * HOUR                                   # the cache entry is gone
    assert pay(db, cache, "key-1", payment) == "already_charged"
    assert db.execute("SELECT count(*) FROM payments").fetchone() == (1,)

def test_same_key_different_payload_is_rejected(setup):
    now, db, cache = setup
    pay(db, cache, "key-1", {"payment_id": "pay_789", "amount": 4200})
    with pytest.raises(KeyReusedWithDifferentPayload):
        pay(db, cache, "key-1", {"payment_id": "pay_790", "amount": 9900})`,
      explanation:
        "The cache is a fast path and a source of stored responses; the PRIMARY KEY on payment_id is the business rule that never expires. The injected clock jumps 25 hours in a single line. The second test covers the other contract of an idempotency key: reusing an active key with a different payload is a client bug, and should be rejected (typically 422 or 409), not silently answered with the old result.",
    },

    // 2. Retry storms
    {
      type: "text",
      content:
        "2. Retry storms and jitter. When a dependency fails, every client sees the failure at about the same moment. With plain exponential backoff, they also retry at the same moments (0.5 s, 1 s, 2 s, ...), hitting the recovering service in synchronized waves. Full jitter picks a random delay between 0 and the exponential cap, so the retries spread out.",
    },
    {
      type: "code",
      language: "python",
      code: `import random
from collections import Counter

def retry_delay(attempt: int, rng: random.Random, jitter: bool = True,
                retry_after: float | None = None) -> float:
    cap = min(30.0, 0.5 * 2 ** attempt)                 # exponential, capped at 30 s
    delay = rng.uniform(0, cap) if jitter else cap      # "full jitter"
    return max(delay, retry_after or 0.0)               # never earlier than the server asked

def busiest_100ms(delays: list[float]) -> int:
    return max(Counter(int(d * 10) for d in delays).values())

def test_jitter_spreads_1000_synchronized_clients():
    rng = random.Random(42)
    without = [retry_delay(3, rng, jitter=False) for _ in range(1_000)]
    with_jitter = [retry_delay(3, rng) for _ in range(1_000)]

    assert busiest_100ms(without) == 1_000      # every client hits the service at t = 4.0 s
    assert busiest_100ms(with_jitter) < 50      # spread over 0-4 s

def test_retry_after_is_a_floor():
    assert retry_delay(0, random.Random(1), retry_after=10.0) == 10.0`,
      explanation:
        "A seeded Random makes the test deterministic. Without jitter, all 1,000 clients retry in the same 100 ms window; with full jitter, the busiest window holds 34. Retry-After acts as a floor: when the server says when to come back, do not come back sooner.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Jitter is one part of a retry policy. Combine it with a maximum number of attempts, an overall deadline (Out of Time: Deadlines, Consistency, and Concurrency Limits), and a retry budget so retries cannot multiply load during an outage.",
    },

    // 3. Graceful shutdown
    {
      type: "text",
      content:
        "3. Graceful shutdown. During a rolling deploy, each old pod gets SIGTERM and a grace period before SIGKILL. A worker in the middle of a 50-observation batch should stop taking new messages, finish the one in flight within a deadline, and acknowledge only what is durably stored. Whatever is left unacknowledged is redelivered to the replacement.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

class Worker:
    def __init__(self, store):
        self.store = store                         # durable and idempotent
        self.stopping = asyncio.Event()            # set by the SIGTERM handler
        self.acked: list[str] = []

    async def run(self, inbox: list[dict]) -> None:
        while inbox and not self.stopping.is_set():   # stop taking new work
            message = inbox[0]
            await self.store(message)
            inbox.pop(0)
            self.acked.append(message["id"])           # ack only after it is durable

async def shutdown(worker: Worker, task: asyncio.Task, deadline: float) -> None:
    worker.stopping.set()
    try:
        async with asyncio.timeout(deadline):
            await task                             # let the in-flight message finish
    except TimeoutError:
        pass                                       # cancelled mid-message: it stays unacked

def test_sigterm_mid_batch_loses_and_duplicates_nothing():
    stored: dict[str, int] = {}

    async def store(message):
        await asyncio.sleep(0.002)
        stored[message["id"]] = stored.get(message["id"], 0) + 1   # stand-in for an upsert

    async def scenario():
        inbox = [{"id": f"obs-{i}"} for i in range(50)]
        first = Worker(store)
        task = asyncio.create_task(first.run(inbox))
        await asyncio.sleep(0.02)                  # SIGTERM arrives partway through
        await shutdown(first, task, deadline=1.0)
        assert 0 < len(first.acked) < 50

        second = Worker(store)                     # the replacement pod
        await second.run(inbox)
        return first.acked + second.acked

    acked = asyncio.run(scenario())
    assert sorted(acked) == sorted(f"obs-{i}" for i in range(50))
    assert set(stored.values()) == {1}`,
      explanation:
        "In production, wire the event to the signal with loop.add_signal_handler(signal.SIGTERM, worker.stopping.set). The test skips the signal and sets the event directly, partway through the batch, then runs a replacement worker on what is left. Every observation is acknowledged exactly once and stored exactly once. If the deadline expires mid-message, that message is cancelled and stays unacknowledged, which is why the store must be idempotent too: graceful shutdown reduces replays but cannot eliminate them.",
    },

    // 4. shield
    {
      type: "text",
      content:
        "4. asyncio.shield(). If a client disconnects, the framework cancels the request handler. Sometimes the work it started (persisting an event that is already half-written) should finish anyway. await asyncio.shield(task) lets the caller be cancelled without cancelling task.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

background: set[asyncio.Task] = set()

async def persist_event(log: list[str]) -> str:
    await asyncio.sleep(0.05)
    log.append("saved")
    return "saved"

async def handle_request(log: list[str]) -> str:
    task = asyncio.create_task(persist_event(log))
    background.add(task)                           # strong reference: not garbage-collected
    task.add_done_callback(background.discard)
    return await asyncio.shield(task)

def test_caller_cancellation_does_not_cancel_the_shielded_work():
    async def scenario():
        log: list[str] = []
        caller = asyncio.create_task(handle_request(log))
        await asyncio.sleep(0.01)
        caller.cancel()                            # the client disconnected
        await asyncio.gather(caller, return_exceptions=True)
        assert caller.cancelled() and log == []

        await asyncio.gather(*background)          # the persistence still finishes
        return log

    assert asyncio.run(scenario()) == ["saved"]`,
      explanation:
        "The caller is cancelled, the persistence finishes, and the test proves both. The background set matters: the event loop keeps only weak references to tasks, so a task nobody references can be garbage-collected before it finishes.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "shield() is not durability. If the process exits, shielded work dies with it; and shield does not stop anyone from cancelling the inner task directly (for example at event-loop shutdown). Anything that must survive a crash belongs in durable storage, such as the outbox from The Dispatch That Never Left.",
    },

    // 5. deque
    {
      type: "text",
      content:
        "5. collections.deque. A double-ended queue has O(1) appends and pops at both ends. list.pop(0) is O(n), because every remaining element shifts left. Draining 100,000 items with list.pop(0) takes on the order of a second; with deque.popleft() it takes milliseconds. deque(maxlen=n) also gives you a bounded sliding window for free.",
    },
    {
      type: "code",
      language: "python",
      code: `from collections import deque

def test_fifo_with_popleft():
    pending = deque(["event_1", "event_2", "event_3"])
    assert pending.popleft() == "event_1"
    pending.append("event_4")
    assert list(pending) == ["event_2", "event_3", "event_4"]

def test_bounded_sliding_window():
    recent_latencies_ms = deque(maxlen=3)
    for latency in [120, 80, 95, 300]:
        recent_latencies_ms.append(latency)        # the oldest value falls off
    assert list(recent_latencies_ms) == [80, 95, 300]`,
      explanation:
        "Good uses: an in-memory retry queue, the last N latency samples, a recent-events buffer. A deque is not a message queue: it is not durable, and unlike asyncio.Queue it cannot make a consumer wait for items or a producer wait for space.",
    },

    // 6. State machines
    {
      type: "text",
      content:
        "6. Hypothesis state-machine testing. Recovery Is the Normal Path generated inputs for a function. Stateful testing generates sequences of operations: take a token, move the clock forward, move it backward, take again. You declare the operations as rules and the facts that must always hold as invariants, and Hypothesis searches for a sequence that breaks one.",
    },
    {
      type: "code",
      language: "python",
      code: `from hypothesis import strategies as st
from hypothesis.stateful import RuleBasedStateMachine, invariant, rule

class TokenBucket:
    def __init__(self, capacity: int, rate: float, clock):
        self.capacity, self.rate, self.clock = capacity, rate, clock
        self.tokens, self.last = float(capacity), clock()

    def allow(self) -> bool:
        now = self.clock()
        self.tokens = min(self.capacity, self.tokens + max(0.0, now - self.last) * self.rate)
        self.last = max(self.last, now)
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False

class BucketMachine(RuleBasedStateMachine):
    def __init__(self):
        super().__init__()
        self.now = 0.0
        self.bucket = TokenBucket(capacity=10, rate=2.0, clock=lambda: self.now)
        self.accepted = 0

    @rule()
    def request(self):
        self.accepted += self.bucket.allow()

    @rule(seconds=st.floats(min_value=-5, max_value=5))
    def move_clock(self, seconds):
        self.now += seconds                         # including backwards

    @invariant()
    def tokens_stay_in_range(self):
        assert 0 <= self.bucket.tokens <= self.bucket.capacity

    @invariant()
    def never_more_than_capacity_plus_refill(self):
        # Reference model: you can never accept more than the initial burst plus what time refilled.
        assert self.accepted <= 10 + self.bucket.last * 2.0 + 1e-9   # last only moves forward

TestBucketMachine = BucketMachine.TestCase`,
      explanation:
        "The second invariant compares the implementation with a simple reference model: you can never accept more than the initial burst plus what elapsed forward time refilled. Remove the min() cap and Hypothesis reports a two-step failing sequence (move_clock(seconds=1.0), then request()). Rules can move the clock backwards, which example-based tests rarely try.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: Build a retry-safe event processor. process_event(event) stores processed event IDs and prevents duplicate processing. Tests: a new event ID is processed once; the same event delivered twice has one business effect; a database failure followed by recovery ends with the event processed exactly once.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import pytest

@pytest.fixture
def db(tmp_path):
    connection = sqlite3.connect(tmp_path / "events.db")
    connection.executescript("""
        CREATE TABLE processed_events (event_id TEXT PRIMARY KEY);
        CREATE TABLE observations (event_id TEXT, callsign TEXT, signal_db REAL);
    """)
    yield connection
    connection.close()

def process_event(db: sqlite3.Connection, event: dict) -> bool:
    ...  # TODO: in ONE transaction, insert the event_id marker and the observation;
         #       return False if the event_id was already processed

def test_new_event_is_processed_once(db): ...
def test_duplicate_delivery_has_one_effect(db): ...
def test_retry_after_database_failure_processes_once(db): ...`,
      explanation:
        "Bonus: put an expiring idempotency cache in front of the database. Show that once the cache entry expires, the cache alone would let a duplicate through, and that the PRIMARY KEY on event_id still prevents it.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: A client sends a POST. The server commits the transaction, but the connection drops before the response arrives, and the client retries. How do you prevent duplicate processing? Require a stable idempotency key or business operation ID. Enforce uniqueness in the database, and record the operation's result atomically with the business change. On retry, find the completed operation and return the stored result instead of running it again. Test concurrent requests with the same key and crashes immediately after commit. The key distinction: exactly-once request execution is generally impossible to guarantee across a network, but exactly-once business effects can be enforced for particular operations.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: The most dangerous failure is not always an operation that fails. Sometimes it is an operation that succeeds without telling anyone. Reliable backends are designed to recover from that uncertainty.",
    },
  ],
  simulationId: "sim-retries-and-shutdown-01",
  quizId: "quiz-retries-and-shutdown-01",
  tags: [
    "idempotency",
    "retries",
    "jitter",
    "graceful-shutdown",
    "asyncio",
    "collections",
    "property-based-testing",
  ],
  published: true,
  version: 1,
});
