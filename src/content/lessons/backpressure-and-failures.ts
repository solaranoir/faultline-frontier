import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 3 (October 18, 2026). Issue #12. */
export const backpressureAndFailuresLesson = LessonSchema.parse({
  id: "lesson-backpressure-and-failures-01",
  slug: "backpressure-and-failures",
  title: "Accepting Work Isn't Finishing It: Breakers, Backpressure, and Concurrent Failures",
  summary:
    "October 18 engineering lab: circuit-breaker states with a fake clock, bounded queues, cancellation vs rollback, except*, async iterators, and asyncio.Queue.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 55,
  learningObjectives: [
    "Implement and test closed, open, and half-open circuit-breaker states with an injected clock",
    "Apply backpressure with bounded queues instead of letting work pile up",
    "Explain why cancelling a caller is not the same as rolling back remote work",
    "Handle several concurrent failures with ExceptionGroup and except*",
    "Stream values with async generators and test failures midway through a stream",
    "Coordinate producers and consumers with asyncio.Queue, task_done(), and join()",
  ],
  prerequisites: [
    "Circuit Breaker Recovery",
    "TaskGroup: The Posse Stays Together",
    "Out of Time: Deadlines, Consistency, and Concurrency Limits",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: A service that can accept 1,000 events per second but finish only 600 is not healthy; it is failing slowly. This lab covers the tools that keep accepted work and finished work in balance, and that keep one failing dependency from taking everything else down with it.",
    },

    // 1. Circuit breakers
    {
      type: "text",
      content:
        "1. Circuit breakers. A breaker sits in front of a dependency and has three states. CLOSED: requests pass and failures are counted. OPEN: requests are rejected immediately without touching the dependency. HALF-OPEN: after a cool-down, a trial request decides whether to close again or reopen. Example: after five consecutive failures calling a propagation-model API, the breaker opens for 30 seconds.",
    },
    {
      type: "code",
      language: "python",
      code: `import time
from collections.abc import Callable

class CircuitOpen(Exception):
    """Rejected without calling the dependency."""

class CircuitBreaker:
    def __init__(self, threshold: int = 5, reset_after: float = 30.0,
                 clock: Callable[[], float] = time.monotonic):
        self.threshold = threshold
        self.reset_after = reset_after
        self.clock = clock          # injected, so tests control time
        self.failures = 0
        self.state = "closed"
        self.opened_at = 0.0

    def call(self, operation):
        if self.state == "open":
            if self.clock() - self.opened_at < self.reset_after:
                raise CircuitOpen()
            self.state = "half-open"   # cool-down over: allow a trial

        try:
            result = operation()
        except Exception:
            self._record_failure()
            raise
        self.failures = 0
        self.state = "closed"
        return result

    def _record_failure(self):
        self.failures += 1
        if self.state == "half-open" or self.failures >= self.threshold:
            self.state = "open"
            self.opened_at = self.clock()`,
      explanation:
        "The Proving Grounds challenge for Circuit Breaker Recovery grades the counting part of this class. Here it gains the cool-down and the half-open trial. A failed trial reopens immediately: one bad probe is enough evidence.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

class FakeClock:
    def __init__(self):
        self.now = 0.0
    def __call__(self):
        return self.now

def test_breaker_opens_fails_fast_and_recovers():
    clock = FakeClock()
    breaker = CircuitBreaker(threshold=5, reset_after=30, clock=clock)
    calls = 0

    def failing():
        nonlocal calls
        calls += 1
        raise ConnectionError("model API down")

    for _ in range(5):
        with pytest.raises(ConnectionError):
            breaker.call(failing)

    with pytest.raises(CircuitOpen):
        breaker.call(failing)
    assert calls == 5            # the 6th request never reached the dependency

    clock.now += 30              # no real waiting
    assert breaker.call(lambda: "ok") == "ok"
    assert breaker.state == "closed"`,
      explanation:
        "Inject five failures, prove the sixth request never reaches the dependency, advance the fake clock by 30 seconds, and check that a successful trial closes the circuit.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Half-open is where breakers go wrong under concurrency: if every waiting request is let through the moment the cool-down ends, the recovering dependency is flattened again. Allow a limited number of probes (often one) and reject the rest until the probe settles. Edition 15 tests this with ten concurrent requests.",
    },

    // 2. Backpressure
    {
      type: "text",
      content:
        "2. Backpressure. A producer at 1,000 events per second feeding a consumer at 600 grows its queue by about 400 events every second. An unbounded queue does not remove that overload; it postpones it while consuming memory, and every queued event gets staler. Backpressure makes the producer feel the consumer's limit: a bounded queue that blocks the producer, producer throttling, or an explicit rejection.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def test_bounded_queue_applies_backpressure():
    queue: asyncio.Queue[int] = asyncio.Queue(maxsize=10)
    consumed: list[int] = []
    peak = 0

    async def producer():
        nonlocal peak
        for item in range(100):
            await queue.put(item)          # blocks while the queue is full
            peak = max(peak, queue.qsize())

    async def slow_consumer():
        for _ in range(100):
            consumed.append(await queue.get())
            await asyncio.sleep(0)         # deliberately slower than the producer
            queue.task_done()

    await asyncio.gather(producer(), slow_consumer())

    assert peak <= 10                      # never exceeds capacity
    assert consumed == list(range(100))    # nothing disappeared`,
      explanation:
        "Assert all three properties from the brief: the queue never exceeds 10, the producer waits instead of overflowing, and every message is accounted for. To reject instead of block, use put_nowait() and handle asyncio.QueueFull explicitly.",
    },

    // 3. Distributed cancellation
    {
      type: "text",
      content:
        "3. Cancellation does not cross the network. A client that gives up after two seconds cancels its own task, but the database transaction or downstream request it started may keep running. If the remote side has already committed, cancelling the caller cannot undo it.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Cancellation is not rollback. Test cancellation at every resource boundary: start a long operation, cancel the calling task, then assert that connections were released, no half-written state remains, and an uncommitted transaction was rolled back. For work that may already have committed, make retries idempotent rather than hoping cancellation undoes it.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def test_cancelled_caller_rolls_back_uncommitted_work(fake_db):
    started = asyncio.Event()

    async def transfer():
        async with fake_db.transaction():     # rolls back on any exception
            await fake_db.debit("A", 100)
            started.set()
            await asyncio.Event().wait()      # stuck before commit

    task = asyncio.create_task(transfer())
    await started.wait()
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task

    assert fake_db.balance("A") == 1_000      # debit rolled back
    assert fake_db.open_connections == 0      # connection released`,
      explanation:
        "Use Events, not sleeps, to cancel at an exact point. A real database needs the same test against a real connection, because the rollback has to happen on the server.",
    },

    // 4. ExceptionGroup
    {
      type: "text",
      content:
        "4. ExceptionGroup and except* (Python 3.11+). Concurrent work can fail in more than one way at once. An ExceptionGroup carries several exceptions, and each except* clause handles the ones matching its type; a single group can trigger more than one clause.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def main():
    both_ready = asyncio.Event()

    async def fail(error: Exception):
        await both_ready.wait()   # release both failures in the same step
        raise error

    try:
        async with asyncio.TaskGroup() as group:
            group.create_task(fail(ConnectionError("Database unavailable")))
            group.create_task(fail(TimeoutError("API timed out")))
            both_ready.set()
    except* ConnectionError as errors:
        print("Connection failures:", len(errors.exceptions))
    except* TimeoutError as errors:
        print("Timeout failures:", len(errors.exceptions))

asyncio.run(main())
# Connection failures: 1
# Timeout failures: 1`,
      explanation:
        "TaskGroup cancels the remaining children as soon as one fails, so a test that wants both failures must coordinate them. Here both tasks wake in the same event-loop step and raise before cancellation can reach either one.",
    },

    // 5. Async iterators
    {
      type: "text",
      content:
        "5. Async iterators and async for. An async generator yields values as they arrive, awaiting between them without blocking the event loop. It suits streaming API responses and incoming radio observations: data that arrives over time rather than all at once.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from collections.abc import AsyncIterator

async def stream_events(fail_at: int | None = None) -> AsyncIterator[int]:
    for event_id in range(5):
        await asyncio.sleep(0)
        if event_id == fail_at:
            raise ConnectionError("stream dropped")
        yield event_id

async def test_stream_order_and_midway_failure():
    assert [e async for e in stream_events()] == [0, 1, 2, 3, 4]

    seen = []
    with pytest.raises(ConnectionError):
        async for event in stream_events(fail_at=3):
            seen.append(event)
    assert seen == [0, 1, 2]   # consumer kept what arrived before the failure`,
      explanation:
        "Check both that events arrive in order and that the consumer handles an exception raised partway through the stream.",
    },

    // 6. asyncio.Queue
    {
      type: "text",
      content:
        "6. asyncio.Queue. A semaphore limits how many operations run at once; a queue manages work waiting to be done. Producers put(), consumers get(), and each consumer calls task_done() when it finishes an item so that join() can tell when everything has been handled.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import contextlib

async def consumer(queue: asyncio.Queue[int], done: list[int]):
    while True:
        item = await queue.get()
        try:
            await asyncio.sleep(0)    # process
            done.append(item)
        finally:
            queue.task_done()         # bookkeeping, even if processing failed

async def main():
    queue: asyncio.Queue[int] = asyncio.Queue(maxsize=2)
    done: list[int] = []
    worker = asyncio.create_task(consumer(queue, done))

    for item in range(5):
        await queue.put(item)
    await queue.join()                # every item marked done

    worker.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await worker
    assert done == [0, 1, 2, 3, 4]

asyncio.run(main())`,
      explanation:
        "task_done() means the bookkeeping is finished, not that processing succeeded: record failures separately. An asyncio.Queue lives inside one process; for durable messaging between services, use a message broker.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: Build a fault-tolerant event processor. (1) Generate 20 radio observations with an async generator. (2) Put them into an asyncio.Queue(maxsize=5). (3) Process them with two concurrent workers. (4) Simulate intermittent processing failures. (5) Record which observations succeeded and which failed. (6) Verify that every observation is accounted for.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable

async def observations(count: int = 20) -> AsyncIterator[dict]:
    # TODO: yield {"id": n, "signal_db": ...} with an await between items
    ...

async def run_pipeline(process: Callable[[dict], Awaitable[None]],
                       workers: int = 2) -> tuple[list[int], list[int]]:
    queue: asyncio.Queue[dict] = asyncio.Queue(maxsize=5)
    succeeded: list[int] = []
    failed: list[int] = []
    # TODO: start the workers; each one calls process(), records the outcome,
    #       and always calls task_done()
    # TODO: feed the queue from observations(), join(), then stop the workers
    return succeeded, failed`,
      explanation:
        "The invariant to test: sorted(succeeded + failed) == list(range(20)), with no observation counted twice.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus: wrap the simulated database in the CircuitBreaker above with threshold=3, so that after three consecutive failures the workers record observations as failed without calling it. Testing challenge: with pytest-asyncio, assert the queue never holds more than 5 items and that both workers shut down cleanly (no pending tasks left behind).",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: How do rate limiting, concurrency limiting, backpressure, and circuit breakers differ? Rate limiting controls how often requests arrive or are accepted (a token bucket). Concurrency limiting controls how many operations run at once (a semaphore). Backpressure controls how producers respond to limited downstream capacity (a bounded queue). A circuit breaker decides whether requests should reach an unhealthy dependency at all (a state machine). Together they protect a system from overload and cascading failure.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A system's ability to accept work is not the same as its ability to finish work. Reliable architectures account for both.",
    },
  ],
  simulationId: "sim-backpressure-and-failures-01",
  quizId: "quiz-backpressure-and-failures-01",
  tags: [
    "circuit-breaker",
    "backpressure",
    "cancellation",
    "exception-groups",
    "async-iterators",
    "asyncio-queue",
    "pytest",
  ],
  published: true,
  version: 1,
});
