import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 13 (October 28, 2026). Issue #22. */
export const tailLatencyAndIsolationLesson = LessonSchema.parse({
  id: "lesson-tail-latency-and-isolation-01",
  slug: "tail-latency-and-isolation",
  title: "Slow Is Not Down: Hedged Requests, Bulkheads, and Failure Detection",
  summary:
    "October 28 engineering lab: hedged requests with a budget, bulkheads, heartbeat failure detection, asyncio.wait, Protocol-based dependency injection, and virtual clocks.",
  category: "distributed-systems",
  difficulty: "advanced",
  estimatedMinutes: 55,
  learningObjectives: [
    "Cut tail latency with hedged requests, and limit the extra load they create",
    "Isolate resource pools with bulkheads so one slow dependency cannot starve the rest",
    "Treat a missing heartbeat as suspicion, not proof, and handle late or reordered heartbeats",
    "Use asyncio.wait(FIRST_COMPLETED) correctly, including failures and cleanup of pending tasks",
    "Define dependencies with typing.Protocol and let a type checker enforce them",
    "Test time-dependent code with an injected clock and an injected sleep",
  ],
  prerequisites: [
    "The Success Nobody Heard About: Expiring Keys, Retry Storms, and Graceful Shutdown",
    "Circuit Breaker Recovery",
    "The Stale Marshal: Race Conditions at the Frontier",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Dependencies are rarely simply up or down. More often they are slow for some requests, overloaded for a few minutes, or silent for reasons you cannot see. Today's lab covers techniques that keep a service responsive in that grey zone, and the Python tools that make them testable.",
    },

    // 1. Hedged requests
    {
      type: "text",
      content:
        "1. Hedged requests. A retry waits for a failure. A hedge does not: if the first replica has not answered within a threshold (say 200 ms, around the p95), send the same read to a second replica and take whichever succeeds first. Most requests never trigger the hedge; the slow tail gets a second chance.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def hedged(replicas, hedge_after: float, max_requests: int = 2):
    """Call replicas[0]; if it is slow, also call the next one. First success wins."""
    pending: set[asyncio.Task] = set()
    errors: list[BaseException] = []
    try:
        for replica in replicas[:max_requests]:            # the request budget
            pending.add(asyncio.create_task(replica()))
            done, pending = await asyncio.wait(pending, timeout=hedge_after,
                                               return_when=asyncio.FIRST_COMPLETED)
            for task in done:
                if task.exception() is None:
                    return task.result()
                errors.append(task.exception())            # a fast failure is not a win
        while pending:                                      # budget spent: wait for the rest
            done, pending = await asyncio.wait(pending, return_when=asyncio.FIRST_COMPLETED)
            for task in done:
                if task.exception() is None:
                    return task.result()
                errors.append(task.exception())
        raise ExceptionGroup("every replica failed", errors)
    finally:
        for task in pending:
            task.cancel()                                   # do not leave losers running
        await asyncio.gather(*pending, return_exceptions=True)

def replica(name: str, delay: float, calls: list[str], fail: bool = False):
    async def call():
        calls.append(name)
        try:
            await asyncio.sleep(delay)
        except asyncio.CancelledError:
            calls.append(f"{name} cancelled")
            raise
        if fail:
            raise ConnectionError(name)
        return name
    return call

def test_slow_primary_is_hedged_and_cancelled():
    calls: list[str] = []
    result = asyncio.run(hedged([replica("primary", 1.0, calls),
                                 replica("secondary", 0.01, calls)], hedge_after=0.05))
    assert result == "secondary"
    assert calls == ["primary", "secondary", "primary cancelled"]

def test_fast_primary_sends_no_hedge():
    calls: list[str] = []
    asyncio.run(hedged([replica("primary", 0.01, calls),
                        replica("secondary", 0.01, calls)], hedge_after=0.05))
    assert calls == ["primary"]

def test_first_completed_failure_does_not_end_the_race():
    calls: list[str] = []
    result = asyncio.run(hedged([replica("primary", 0.2, calls),
                                 replica("secondary", 0.0, calls, fail=True)], hedge_after=0.05))
    assert result == "primary"                              # waited past the fast failure`,
      explanation:
        "Three behaviors are tested: the slow primary is hedged and then cancelled, a fast primary sends no hedge at all, and a fast failure does not end the race (the function keeps waiting for a success). max_requests is the request budget: hedging can never more than double the traffic for one call.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Hedging adds load exactly when the system may be struggling, and it runs the operation twice. Use it only for idempotent reads, trigger it on a latency percentile rather than a fixed small delay, cap it with a budget (for example hedges at most 5% of requests), and make sure both replicas satisfy your consistency requirements.",
    },

    // 2. Bulkheads
    {
      type: "text",
      content:
        "2. The bulkhead pattern. Ships are divided into watertight compartments so one breach does not sink the ship. A bulkhead in software gives each kind of work its own resource pool. If /predictions (an expensive model call) and /observations (a quick database read) share 10 slots, slow predictions take all 10 and observations wait in line behind them.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import time

async def call(pool: asyncio.Semaphore, seconds: float) -> None:
    async with pool:
        await asyncio.sleep(seconds)

async def observation_latency(predictions_pool, observations_pool) -> float:
    # 20 slow prediction requests arrive first and grab whatever they can.
    slow = [asyncio.create_task(call(predictions_pool, 0.5)) for _ in range(20)]
    await asyncio.sleep(0)
    started = time.monotonic()
    await call(observations_pool, 0.01)                     # one cheap observation query
    elapsed = time.monotonic() - started
    for task in slow:
        task.cancel()
    await asyncio.gather(*slow, return_exceptions=True)
    return elapsed

def test_shared_pool_lets_predictions_starve_observations():
    async def scenario():
        shared = asyncio.Semaphore(10)
        return await observation_latency(shared, shared)
    assert asyncio.run(scenario()) >= 0.5                   # waited behind predictions

def test_bulkheads_keep_observations_fast():
    async def scenario():
        return await observation_latency(asyncio.Semaphore(5), asyncio.Semaphore(10))
    assert asyncio.run(scenario()) < 0.1`,
      explanation:
        "The same 20 slow prediction requests and one quick observation query, twice. With a shared pool of 10, the observation waits at least 0.5 s for a slot. With separate pools of 5 and 10, it finishes in about 10 ms. The bulkhead does not make predictions faster; it stops them from taking everything else down.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "A circuit breaker and a bulkhead solve different problems. A breaker stops calling a dependency that looks unhealthy. A bulkhead limits how much of your capacity any one dependency can consume, healthy or not. Services usually need both.",
    },

    // 3. Heartbeats
    {
      type: "text",
      content:
        "3. Heartbeats and failure detection. A coordinator expects a heartbeat from each ingestion worker every 5 seconds and marks a worker suspected after 15 seconds of silence. Silence is evidence, not proof: the worker may be paused for garbage collection, stuck behind a congested link, or perfectly healthy with its heartbeats delayed.",
    },
    {
      type: "code",
      language: "python",
      code: `class FailureDetector:
    def __init__(self, clock, suspect_after: float = 15.0):
        self.clock, self.suspect_after = clock, suspect_after
        self.last: dict[str, tuple[int, float]] = {}       # worker -> (sequence, received_at)

    def heartbeat(self, worker: str, sequence: int) -> None:
        seen = self.last.get(worker)
        if seen is not None and sequence <= seen[0]:
            return                                          # late or duplicate: ignore
        self.last[worker] = (sequence, self.clock())

    def status(self, worker: str) -> str:
        sequence, received_at = self.last[worker]
        return "suspected" if self.clock() - received_at > self.suspect_after else "alive"

def test_silence_raises_suspicion_and_a_new_heartbeat_clears_it():
    now = [0.0]
    detector = FailureDetector(clock=lambda: now[0])
    detector.heartbeat("worker-1", sequence=1)

    now[0] = 15.0
    assert detector.status("worker-1") == "alive"           # boundary: not yet
    now[0] = 15.1
    assert detector.status("worker-1") == "suspected"       # dropped or delayed heartbeats
    detector.heartbeat("worker-1", sequence=4)
    assert detector.status("worker-1") == "alive"           # it was only slow

def test_out_of_order_heartbeat_does_not_refresh():
    now = [0.0]
    detector = FailureDetector(clock=lambda: now[0])
    detector.heartbeat("worker-1", sequence=5)
    now[0] = 20.0
    detector.heartbeat("worker-1", sequence=3)              # an old packet arrives late
    assert detector.status("worker-1") == "suspected"`,
      explanation:
        "Sequence numbers handle out-of-order and duplicate heartbeats: an old packet that arrives late must not make a dead worker look alive. The boundary test (alive at exactly 15.0 s, suspected at 15.1 s) pins down the threshold. A suspected worker that sends a new heartbeat becomes alive again.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Suspicion must not hand out exclusive ownership on its own. If the coordinator reassigns a suspected worker's partition, the old worker may still be running and writing. Give ownership as a lease with a fencing token, and have the storage reject writes with an old token, as in The Stale Marshal.",
    },

    // 4. asyncio.wait
    {
      type: "text",
      content:
        "4. asyncio.wait(). gather() waits for everything. wait() returns (done, pending) as soon as its condition is met: FIRST_COMPLETED, FIRST_EXCEPTION, or ALL_COMPLETED, optionally with a timeout. It does not cancel anything for you, and it does not raise; failures sit inside the done tasks.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def fetch(delay: float, name: str, fail: bool = False) -> str:
    await asyncio.sleep(delay)
    if fail:
        raise ConnectionError(name)
    return name

def test_first_completed_can_be_a_failure():
    async def scenario():
        tasks = [asyncio.create_task(fetch(0.5, "primary")),
                 asyncio.create_task(fetch(0.01, "secondary", fail=True))]
        done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        try:
            (first,) = done
            return type(first.exception()), len(pending)
        finally:
            for task in pending:
                task.cancel()
            await asyncio.gather(*pending, return_exceptions=True)   # await the cleanup

    assert asyncio.run(scenario()) == (ConnectionError, 1)`,
      explanation:
        "FIRST_COMPLETED means the first task to finish, including one that raised, which is why the hedging function in section 1 checks task.exception() and keeps waiting. Cancel what is still pending and then await it, so cleanup inside those tasks actually runs before you return.",
    },

    // 5. Protocol
    {
      type: "text",
      content:
        "5. typing.Protocol. A Protocol describes an interface by its shape. Any class with a matching get() method satisfies ObservationRepository without inheriting from it, so tests can pass an in-memory fake and production can pass a database repository.",
    },
    {
      type: "code",
      language: "python",
      code: `from typing import Protocol

class ObservationRepository(Protocol):
    def get(self, observation_id: int) -> dict[str, int]: ...

class MemoryRepository:                     # no inheritance needed
    def get(self, observation_id: int) -> dict[str, int]:
        return {"id": observation_id}

class BrokenRepository:
    def get(self, observation_id: str) -> dict[str, int]:   # wrong parameter type
        return {"id": int(observation_id)}

def fetch_observation(repository: ObservationRepository, observation_id: int) -> dict[str, int]:
    return repository.get(observation_id)

fetch_observation(MemoryRepository(), 42)          # OK
fetch_observation(BrokenRepository(), 42)          # type checker error: incompatible "get"`,
      explanation:
        "This file runs without error; the check is static. mypy --strict reports: Argument 1 to \"fetch_observation\" has incompatible type \"BrokenRepository\"; expected \"ObservationRepository\", and shows the expected and actual get() signatures. Add @runtime_checkable if you also need isinstance() checks, but note that they only test that the method names exist.",
    },

    // 6. Virtual clocks
    {
      type: "text",
      content:
        "6. Virtual clocks. Leases, rate limits, retries, and expiry all depend on time. Inject the clock, and tests can jump straight to the boundary instead of sleeping. One trap: a fake clock controls your own time calculations, but asyncio.sleep() still waits in real time on the event loop's clock. Inject the sleep as well.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

class FakeClock:
    def __init__(self) -> None:
        self.current = 0.0
        self.sleeps: list[float] = []

    def now(self) -> float:
        return self.current

    def advance(self, seconds: float) -> None:
        self.current += seconds

    async def sleep(self, seconds: float) -> None:          # also replaces asyncio.sleep
        self.sleeps.append(seconds)
        self.advance(seconds)

def is_expired(deadline: float, clock: FakeClock) -> bool:
    return clock.now() >= deadline

def test_lease_expiration():
    clock = FakeClock()
    deadline = clock.now() + 30
    assert not is_expired(deadline, clock)
    clock.advance(29)
    assert not is_expired(deadline, clock)
    clock.advance(1)
    assert is_expired(deadline, clock)

async def poll_until_ready(check, clock, interval: float = 5.0, timeout: float = 60.0) -> bool:
    deadline = clock.now() + timeout
    while clock.now() < deadline:
        if await check():
            return True
        await clock.sleep(interval)                         # injected, not asyncio.sleep
    return False

def test_polling_a_minute_takes_no_real_time():
    clock = FakeClock()

    async def never_ready() -> bool:
        return False

    assert asyncio.run(poll_until_ready(never_ready, clock)) is False
    assert clock.sleeps == [5.0] * 12 and clock.now() == 60.0`,
      explanation:
        "The first test is the lease boundary from the brief: not expired at 29 s, expired at 30 s. The second polls for a full simulated minute in no real time, because poll_until_ready() calls clock.sleep() rather than asyncio.sleep(). The test also records each sleep, so it can assert on the retry schedule.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: Build a bulkhead-protected API client. (1) Give service A a concurrency limit of 3. (2) Give service B a separate limit of 5. (3) Simulate service A becoming extremely slow. (4) Verify that service B keeps processing requests. (5) Record the maximum number of concurrent operations for each service.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

class AdmissionTimeout(Exception):
    pass

class Bulkhead:
    def __init__(self, limit: int, admission_timeout: float | None = None):
        self._slots = asyncio.Semaphore(limit)
        self.admission_timeout = admission_timeout
        self.active = 0
        self.peak = 0

    async def run(self, operation):
        ...  # TODO: acquire a slot (raise AdmissionTimeout if waiting too long);
             #       track active and peak; always release the slot

def test_slow_service_a_does_not_block_service_b(): ...
def test_peak_concurrency_never_exceeds_each_limit(): ...
def test_waiting_too_long_for_a_slot_fails_fast(): ...`,
      explanation:
        "Bonus: the admission timeout. Wrap the semaphore acquire in asyncio.timeout(admission_timeout) so a request waiting too long for one of service A's slots gets a controlled failure (a 503 at the API) instead of waiting indefinitely.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: Your API's p99 latency rises suddenly, but the average stays the same. What would you investigate? Look at latency distributions by endpoint and by dependency to find where the slowest requests spend their time. Check connection-pool saturation, queueing delays, database contention, and external API latency, and look for resource exhaustion that correlates across services. Depending on what you find: bulkheads, adjusted concurrency limits, or hedged requests for suitable reads. Validate the fix with load tests that measure p95 and p99, not averages.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A healthy system is not one where every dependency always responds quickly. It is one where a slow dependency does not get to dictate the health of everything else.",
    },
  ],
  simulationId: "sim-tail-latency-and-isolation-01",
  quizId: "quiz-tail-latency-and-isolation-01",
  tags: [
    "tail-latency",
    "hedging",
    "bulkheads",
    "failure-detection",
    "asyncio",
    "typing",
    "testing",
  ],
  published: true,
  version: 1,
});
