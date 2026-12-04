import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 21 (November 5) and the December 4 daily. Issues #31, #56. */
export const cacheCreekLesson = LessonSchema.parse({
  id: "lesson-cache-creek-01",
  slug: "cache-creek",
  title: "The Stampede at Cache Creek: Herds, Global Limits, and Exhausted Pools",
  summary:
    "Two briefs, one module about bounded resource use under pressure: thundering herds on recovery, per-process vs global limits, connection-pool exhaustion, cache stampedes, load shedding, asyncio.wait with cancellation, shared deadlines, async context manager tests, typing.Self, and tracemalloc. Ends with a graded challenge.",
  category: "distributed-systems",
  difficulty: "advanced",
  estimatedMinutes: 60,
  learningObjectives: [
    "Measure peak concurrency for immediate retries, jittered retries, and a bounded queue after a recovery",
    "Explain why per-process semaphores do not enforce a global provider limit, and test a shared budget",
    "Test connection-pool exhaustion: predictable acquisition timeouts, release, and recovery",
    "Shed load with a fast 503 so accepted requests finish and the service recovers without a restart",
    "Use asyncio.wait() with a timeout, then cancel, await, and report the pending tasks",
    "Test async context managers on success, error, cancellation, and setup failure",
    "Find persistent memory growth with tracemalloc and tell it apart from one-time initialization",
  ],
  prerequisites: [
    "Don't Multiply the Damage: Retry Budgets, Request Coalescing, and Adaptive Limits",
    "The Half-Open Stampede: Recovery Is a Workload of Its Own",
    "Out of Time: Deadlines, Consistency, and Concurrency Limits",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The solar-data provider behind Radio Atlas goes down for two minutes. Five hundred requests pile up. When it comes back, they all retry at once, the hot forecast key has expired, every request misses the cache, the database pool's connections are all taken, and the provider falls over again. Nothing in the business logic is wrong. The system simply had no bound on how much it would try at once. This module merges two briefs about bounded resource use, and ends with a graded challenge: The Stampede at Cache Creek.",
    },

    // 1. Thundering herds
    {
      type: "text",
      content:
        "1. Thundering herds during recovery. A thundering herd is many clients doing the same thing at the same moment, and recovery is when it happens: everything that waited during the outage resumes together. The Half-Open Stampede covered this for a circuit breaker's probes. The brief's test compares three strategies by the number that matters to the provider, peak concurrency.",
    },
    {
      type: "code",
      language: "python",
      code: `import random

SERVICE_MS = 100  # the provider spends 100 ms on each request


def peak_concurrency(starts):
    """Most requests in flight at once, given when each one starts (in ms)."""
    ends = [t + SERVICE_MS for t in starts]
    events = sorted([(t, 1) for t in starts] + [(t, -1) for t in ends])  # ends sort first
    current = peak = 0
    for _, change in events:
        current += change
        peak = max(peak, current)
    return peak


def immediate(clients):
    return [0] * clients  # everyone retries the moment the provider is back


def jittered(clients, window_ms, rng):
    return [rng.randrange(window_ms) for _ in range(clients)]


def bounded_queue(clients, workers):
    # each worker takes the next request from a queue when it finishes one
    return [(i // workers) * SERVICE_MS for i in range(clients)]


def test_compare_recovery_strategies():
    rng = random.Random(7)  # seeded, so the test is deterministic
    assert peak_concurrency(immediate(500)) == 500
    assert peak_concurrency(jittered(500, window_ms=5_000, rng=rng)) < 30
    assert peak_concurrency(bounded_queue(500, workers=20)) == 20

    # the bounded queue's price: the last client finishes after 25 rounds
    assert max(bounded_queue(500, workers=20)) + SERVICE_MS == 2_500`,
      explanation:
        "A small model with integer milliseconds and a seeded RNG, so the comparison is exact and repeatable. Immediate retries hit the provider with all 500 at once. Jitter over 5 seconds brings the peak to about 20, but only on average: it has no hard ceiling. A bounded queue with 20 workers guarantees 20, at the price of queueing delay (the last client finishes at 2.5 s). Jitter spreads retries over time; a concurrency limit caps them. Recovery usually needs both.",
    },

    // 2. Global limits
    {
      type: "text",
      content:
        "2. Per-process vs global limits. An asyncio.Semaphore limits coroutines in one event loop. Deploy four FastAPI instances, each with Semaphore(20), and the provider that allows 20 concurrent requests receives up to 80. Each instance is correct on its own; together they are not.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio


class Provider:
    """Counts how many requests are in flight at once across all instances."""

    def __init__(self):
        self.active = self.peak = 0

    async def call(self, gate):
        self.active += 1
        self.peak = max(self.peak, self.active)
        await gate.wait()
        self.active -= 1


async def run_instances(semaphores, requests_each, provider):
    gate = asyncio.Event()

    async def request(limit):
        async with limit:
            await provider.call(gate)

    tasks = [asyncio.create_task(request(s)) for s in semaphores for _ in range(requests_each)]
    for _ in range(5):
        await asyncio.sleep(0)  # let every request reach the provider or its semaphore
    peak = provider.peak
    gate.set()
    await asyncio.gather(*tasks)
    return peak


def test_four_local_semaphores_allow_80():
    local = [asyncio.Semaphore(20) for _ in range(4)]  # one per FastAPI instance
    assert asyncio.run(run_instances(local, 30, Provider())) == 80


def test_one_shared_budget_holds_20():
    async def scenario():
        shared = asyncio.Semaphore(20)  # stands in for a central permit service
        return await run_instances([shared] * 4, 30, Provider())

    assert asyncio.run(scenario()) == 20`,
      explanation:
        "The first test gives each simulated instance its own semaphore and measures 80 concurrent provider calls. The second shares one budget and measures 20. In a real deployment the shared budget lives outside the processes: a central queue drained by a bounded worker pool, or a distributed permit service. Permits there must expire so a crashed holder cannot keep them forever, and an expired holder may still be running, so a strict limit also needs the fencing from The Expiring Claim.",
    },

    // 3. Pool exhaustion
    {
      type: "text",
      content:
        "3. Connection-pool exhaustion and starvation. When every pooled connection is checked out, the next request waits. Without a bound on that wait, requests pile up until the whole API stops responding, even though CPU and memory look healthy. A common cause is holding a connection while waiting on something else, such as an external API call. The brief's setup is SQLAlchemy with pool_size=3, max_overflow=0, and pool_timeout=1.",
    },
    {
      type: "code",
      language: "python",
      code: `import time

import pytest
from sqlalchemy import create_engine, exc, text
from sqlalchemy.pool import QueuePool


@pytest.fixture
def engine(tmp_path):
    engine = create_engine(
        f"sqlite:///{tmp_path / 'atlas.db'}",
        poolclass=QueuePool,
        pool_size=3,
        max_overflow=0,
        pool_timeout=0.2,  # the brief uses 1 s; shorter keeps the test fast
    )
    yield engine
    engine.dispose()


def test_saturated_pool_times_out_then_recovers(engine):
    held = [engine.connect() for _ in range(3)]  # three slow requests hold everything

    started = time.monotonic()
    with pytest.raises(exc.TimeoutError):
        engine.connect()  # the fourth waits pool_timeout, then fails cleanly
    assert 0.15 < time.monotonic() - started < 1.0

    held.pop().close()  # one request finishes and returns its connection
    with engine.connect() as connection:
        assert connection.execute(text("SELECT 1")).scalar() == 1

    for connection in held:
        connection.close()
    assert engine.pool.checkedout() == 0  # nothing leaked`,
      explanation:
        "Three held connections saturate the pool. The fourth request waits pool_timeout and raises sqlalchemy.exc.TimeoutError, a predictable failure instead of a hang. Returning one connection lets the next request through, and checkedout() confirms nothing leaked. Testing tip: measure the time to acquire a connection separately from the time the SQL takes; starvation shows up only in the first. Then fix the cause: release the connection before the slow network call.",
    },

    // 4. Cache stampedes
    {
      type: "text",
      content:
        "4. Cache stampedes. When a hot key expires, every request that arrives before it is refilled misses and goes to the database. Don't Multiply the Damage built the fix, request coalescing (singleflight): the first miss starts one fetch and everyone else awaits it, with shield() so one cancelled caller does not cancel it for the rest. Two things make it production-ready, and both are in today's graded challenge. Expiry jitter: if 1,000 keys are cached at the same moment with the same TTL, they also expire together, so add a random extra to each TTL. And an upstream cap: coalescing makes one fetch per key, but 200 different cold keys still mean 200 fetches.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Testing tip for coalescing: expire the key, start 100 concurrent requests, and assert exactly one underlying fetch. Then make that fetch fail: every waiter should see the error, nothing should be cached, and the next request should try again.",
    },

    // 5. Load shedding
    {
      type: "text",
      content:
        "5. Load shedding and admission control. An overloaded service that accepts everything serves everyone slowly and then no one. Admission control rejects excess work quickly, before it has any side effects, so the work already accepted can finish. A Controlled Outcome for Every Message covered shedding in a consumer; here it is at the request level, with the brief's numbers: 50 in flight, 200 overlapping requests.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio


class AdmissionGate:
    """Accepts at most max_in_flight requests; the rest get 503 immediately."""

    def __init__(self, max_in_flight):
        self.max_in_flight = max_in_flight
        self.in_flight = 0

    async def handle(self, work):
        if self.in_flight >= self.max_in_flight:
            return 503  # rejected before any side effect
        self.in_flight += 1
        try:
            await work()
            return 200
        finally:
            self.in_flight -= 1


def test_200_overlapping_requests_then_recovery():
    async def scenario():
        gate, release = AdmissionGate(50), asyncio.Event()
        burst = [asyncio.create_task(gate.handle(release.wait)) for _ in range(200)]
        await asyncio.sleep(0)
        release.set()
        statuses = await asyncio.gather(*burst)

        async def quick():
            pass

        after = await gate.handle(quick)  # no restart needed
        return statuses, after, gate.in_flight

    statuses, after, in_flight = asyncio.run(scenario())
    assert statuses.count(200) == 50 and statuses.count(503) == 150
    assert after == 200 and in_flight == 0`,
      explanation:
        "150 requests get 503 at once, the 50 accepted ones finish with 200, and the next request after the burst succeeds: the service recovered without a restart. The finally clause matters: if a failing request did not decrement in_flight, the gate would slowly close for good. Return 503 with a Retry-After header when the service is overloaded, and 429 when a particular client is over its quota.",
    },

    // 6. asyncio.wait
    {
      type: "text",
      content:
        "6. asyncio.wait() for selective completion. Slow Is Not Down used asyncio.wait() for hedged requests. The brief's pattern is a set of health checks with an overall timeout: wait() returns done and pending sets instead of raising, so you decide what to do with each. Two details are easy to miss: cancelling the pending tasks only requests it, so await them afterward, and wait() raises ValueError for an empty set.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio


async def bounded_checks(checks, timeout):
    if not checks:
        return {}
    tasks = {asyncio.create_task(check(), name=check.__name__) for check in checks}
    done, pending = await asyncio.wait(tasks, timeout=timeout)
    for task in pending:
        task.cancel()
    await asyncio.gather(*pending, return_exceptions=True)  # wait until they have stopped
    results = {task.get_name(): "timed out" for task in pending}
    for task in done:
        error = task.exception()
        results[task.get_name()] = repr(error) if error else task.result()
    return results


async def fast():
    return "ok"


async def failing():
    raise ConnectionError("dns")


async def slow():
    await asyncio.sleep(3600)


def test_fast_failing_and_slow_checks():
    results = asyncio.run(bounded_checks([fast, failing, slow], timeout=0.05))
    assert results == {"fast": "ok", "failing": "ConnectionError('dns')", "slow": "timed out"}


def test_no_checks():
    assert asyncio.run(bounded_checks([], timeout=1)) == {}  # wait() rejects an empty set`,
      explanation:
        "One fast, one failing, and one slow check: the result reports ok, the exception, and timed out. Exceptions from done tasks are collected with task.exception() instead of propagating, so one failing check does not hide the others. The gather over pending tasks waits until they have actually stopped, so no work keeps running after the function returns.",
    },

    // 7. Shared deadline
    {
      type: "text",
      content:
        "7. A shared absolute deadline (recap). Out of Time introduced asyncio.timeout_at(). The new angle is the lab's: time spent waiting for a semaphore permit is part of the request's budget too. A request that waits 1.9 seconds for a permit must not then start a call that takes another second.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest


async def fetch_both(observation, forecast, budget):
    loop = asyncio.get_running_loop()
    async with asyncio.timeout_at(loop.time() + budget):  # loop clock, never time.time()
        return await observation(), await forecast()


def test_second_call_gets_only_the_remaining_budget():
    async def observation():
        await asyncio.sleep(0.15)  # uses most of the 0.2 s budget
        return "obs"

    async def forecast():
        await asyncio.sleep(0.1)  # would fit a fresh 0.2 s timeout, but not what is left
        return "fc"

    with pytest.raises(TimeoutError):
        asyncio.run(fetch_both(observation, forecast, budget=0.2))


def test_waiting_for_a_permit_counts_against_the_deadline():
    async def scenario():
        permits = asyncio.Semaphore(1)
        await permits.acquire()  # another request holds the only permit

        async def call():
            async with permits:
                return "obs"

        with pytest.raises(TimeoutError):
            await fetch_both(call, call, budget=0.05)
        permits.release()
        assert await fetch_both(call, call, budget=0.05) == ("obs", "obs")
        assert not permits.locked()  # the timed-out waiter leaked nothing

    asyncio.run(scenario())`,
      explanation:
        "The first test is the brief's: the second call gets only what the first left, not a fresh allowance. In the second, the only permit is held elsewhere, so the request times out while still queued for it; afterward, the permit is free and the next request succeeds, which proves the timed-out waiter did not leak it. timeout_at() takes loop.time(), the event loop's monotonic clock, never time.time().",
    },

    // 8. Async context managers
    {
      type: "text",
      content:
        "8. Testing async context managers. Cleanup is part of a resource's contract, so test it in every way the block can end: normal completion, an exception inside, cancellation while waiting inside, and failure during setup.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock

import pytest


@asynccontextmanager
async def managed_connection(connection):
    await connection.open()
    try:
        yield connection
    finally:
        await connection.close()


async def use(connection, body):
    async with managed_connection(connection) as c:
        await body(c)


async def succeed(c):
    await c.query()


async def fail(c):
    raise ValueError("processing failed")


@pytest.mark.parametrize("body, error", [(succeed, None), (fail, ValueError)])
def test_closes_on_success_and_on_error(body, error):
    connection = AsyncMock()
    if error:
        with pytest.raises(error):
            asyncio.run(use(connection, body))
    else:
        asyncio.run(use(connection, body))
    connection.open.assert_awaited_once()
    connection.close.assert_awaited_once()


def test_closes_on_cancellation():
    async def scenario():
        connection, entered = AsyncMock(), asyncio.Event()

        async def hang(c):
            entered.set()
            await asyncio.sleep(3600)

        task = asyncio.create_task(use(connection, hang))
        await asyncio.wait_for(entered.wait(), timeout=1)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        return connection

    asyncio.run(scenario()).close.assert_awaited_once()


def test_setup_failure_skips_close():
    connection = AsyncMock()
    connection.open.side_effect = ConnectionError("refused")
    with pytest.raises(ConnectionError):
        asyncio.run(use(connection, succeed))
    connection.close.assert_not_awaited()  # open() must clean up its own partial work`,
      explanation:
        "AsyncMock records awaits, so assert_awaited_once() checks close() ran exactly once in each case. Cancellation arrives as CancelledError at the await inside the block, and the finally clause still runs. Setup failure is the odd one: if open() raises, the with block never started and close() is not called, so open() itself must clean up anything it acquired before failing. Don't Multiply the Damage covered contextlib.aclosing() for the same problem in async generators.",
    },

    // 9. typing.Self
    {
      type: "text",
      content:
        "9. typing.Self for fluent builders. Python 3.11 added typing.Self, the type of the current instance, including subclasses. It matters for methods that return self: annotated as -> RetryPolicy, a chain on a subclass loses the subclass type, and the type checker rejects any subclass-only method later in the chain.",
    },
    {
      type: "code",
      language: "python",
      code: `from typing import Self


class RetryPolicy:
    def __init__(self):
        self.max_attempts = 3
        self.delay = 0.5

    def with_attempts(self, attempts: int) -> Self:
        self.max_attempts = attempts
        return self

    def with_delay(self, delay: float) -> Self:
        self.delay = delay
        return self


class JitteredPolicy(RetryPolicy):
    def __init__(self):
        super().__init__()
        self.jitter = 0.0

    def with_jitter(self, jitter: float) -> Self:
        self.jitter = jitter
        return self


def test_inherited_methods_keep_the_subclass_type():
    # With "-> RetryPolicy" instead of Self, a type checker would reject .with_jitter here.
    policy = JitteredPolicy().with_attempts(5).with_delay(1.0).with_jitter(0.2)
    assert isinstance(policy, JitteredPolicy)
    assert (policy.max_attempts, policy.delay, policy.jitter) == (5, 1.0, 0.2)


def test_self_does_not_make_it_immutable():
    base = RetryPolicy()
    tuned = base.with_attempts(9)
    assert tuned is base and base.max_attempts == 9  # the "builder" changed the original`,
      explanation:
        "With -> Self, JitteredPolicy().with_attempts(5) is still a JitteredPolicy to mypy or pyright, so .with_jitter() type-checks. The runtime test only shows the chain works; run a type checker to see the annotation's effect. The second test is the brief's warning: Self is a typing feature, not immutability. These builders change the original object, so two callers sharing one policy can surprise each other.",
    },

    // 10. tracemalloc
    {
      type: "text",
      content:
        "10. tracemalloc for memory leaks. tracemalloc records where Python objects were allocated. The question in a leak investigation is not whether memory grew, but whether it keeps growing: caches and lookup tables grow once, leaks grow with every batch.",
    },
    {
      type: "code",
      language: "python",
      code: `import gc
import linecache
import tracemalloc
from itertools import pairwise

_lookup_table = []
_seen_requests = []


def warm_up():
    if not _lookup_table:
        _lookup_table.extend(range(50_000))  # one-time initialization


def handle_request(n, leaky):
    warm_up()
    if leaky:
        _seen_requests.append(bytearray(1_000))  # kept forever by accident
    return n * 2


def growth_per_batch(leaky, batches=3, size=500):
    tracemalloc.start()
    sizes = []
    for _ in range(batches):
        for n in range(size):
            handle_request(n, leaky)
        gc.collect()
        sizes.append(tracemalloc.get_traced_memory()[0])
    tracemalloc.stop()
    _seen_requests.clear()
    return [later - earlier for earlier, later in pairwise(sizes)]


def test_one_time_initialization_is_not_a_leak():
    _lookup_table.clear()
    assert all(growth < 50_000 for growth in growth_per_batch(leaky=False))


def test_persistent_growth_between_batches_is():
    assert all(growth > 400_000 for growth in growth_per_batch(leaky=True))


def test_snapshot_comparison_points_at_the_line():
    tracemalloc.start()
    handle_request(0, leaky=True)
    gc.collect()
    before = tracemalloc.take_snapshot()
    for n in range(200):
        handle_request(n, leaky=True)
    gc.collect()
    after = tracemalloc.take_snapshot()
    tracemalloc.stop()
    _seen_requests.clear()
    top = after.compare_to(before, "lineno")[0].traceback[0]
    assert "kept forever" in linecache.getline(top.filename, top.lineno)`,
      explanation:
        "Each test runs batches of 500 requests and measures traced memory after each. The first batch pays for the 50,000-item lookup table, so growth is measured between later batches: near zero for the healthy handler, about 500 KB per batch for the leaky one. The last test compares two snapshots and checks that the top difference points at the leaking line. tracemalloc misses some native allocations (C extensions, for example), so confirm production leaks with process-level measurements too.",
    },

    // Lab
    {
      type: "text",
      content:
        "15-MINUTE LAB: The Stampede at Cache Creek, a graded challenge in the Proving Grounds. Build AsyncCache.get(key, fetcher) with request coalescing, plus the brief's stretch goals as requirements: a TTL measured with an injected clock, a random extra per value from an injected rng, and a cap on concurrent upstream fetches across all keys. Public tests: 100 concurrent requests make one fetch, different keys fetch concurrently, a failed fetch is shared by its waiters but not cached, one cancelled caller does not cancel the shared fetch, and expiry happens exactly at stored time + ttl + jitter * rng(). A hidden test checks the upstream cap.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus (not graded): serve the stale value while one background fetch refreshes it (stale-while-revalidate), and decide how long a stale value may be served. Then wrap the fetcher in the AdmissionGate from section 5 and test what callers see when the gate sheds load.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: You deploy a FastAPI application across five instances, each with asyncio.Semaphore(10). Your provider allows 20 concurrent requests globally. How do you enforce that? A local semaphore only coordinates coroutines in its own event loop, so five instances can send 50 requests at once. Enforce the limit in one place: a central queue with a bounded worker pool, or a distributed permit service. Define how permits expire and recover after a holder crashes, and remember that a holder whose permit expired may still be running. Then load-test all five instances together and check that aggregate provider concurrency stays at 20. A central queue is simpler when the work can be asynchronous; a distributed semaphore fits synchronous request paths but needs careful failure handling.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A concurrency limit is only as global as the system enforcing it. Reliability requires not only correct behavior under normal conditions, but bounded resource use under abnormal ones.",
    },
  ],
  simulationId: "sim-cache-creek-01",
  quizId: "quiz-cache-creek-01",
  codingChallengeId: "challenge-cache-creek",
  tags: [
    "thundering-herd",
    "concurrency-limits",
    "connection-pools",
    "caching",
    "load-shedding",
    "asyncio",
    "tracemalloc",
  ],
  published: true,
  version: 1,
});
