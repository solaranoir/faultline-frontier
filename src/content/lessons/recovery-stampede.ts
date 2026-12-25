import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 15 (October 30), Edition 26 (November 10), and the November 16 daily. Issues #24, #38, #42. */
export const recoveryStampedeLesson = LessonSchema.parse({
  id: "lesson-recovery-stampede-01",
  slug: "recovery-stampede",
  title: "The Half-Open Stampede: Recovery Is a Workload of Its Own",
  summary:
    "Three briefs, one module: half-open probes under concurrency, deadline budgets, adaptive failure detection, partition reconciliation, event-loop lag, to_thread and context, task leaks, AsyncMock sequences, and StrEnum state machines. Ends with a graded challenge.",
  category: "distributed-systems",
  difficulty: "advanced",
  estimatedMinutes: 70,
  learningObjectives: [
    "Explain why a half-open breaker must admit a bounded number of probes, and reproduce the stampede when it does not",
    "Stop starting retries that cannot finish within the caller's remaining deadline",
    "Tell a slow worker from a dead one with a failure detector that adapts to each worker's rhythm",
    "Reconcile conflicting updates after a partition with a deterministic policy and an audit trail",
    "Measure event-loop lag, and move blocking calls to threads without losing request context",
    "Find leaked background tasks with owned-task tracking",
    "Model breaker states with StrEnum and enforce transitions explicitly",
  ],
  prerequisites: [
    "Circuit Breaker Recovery",
    "to_thread: Don't Block the Trail",
    "Don't Multiply the Damage: Retry Budgets, Request Coalescing, and Adaptive Limits",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Three briefs (October 30, November 10, and November 16) kept returning to the same uncomfortable fact: a service can survive an outage and then collapse during recovery. When a dependency comes back, the backlog of waiting requests, retries, and probes can knock it straight over again. This module brings those briefs together and finishes with a graded challenge: The Half-Open Stampede.",
    },

    // 1. Half-open
    {
      type: "text",
      content:
        "1. The half-open stampede. Circuit Breaker Recovery covered the states and their transitions, why half-open admits a single probe, and a RecoveringBreaker that makes the recovery decisions for one caller at a time. Its docstring admits the gap this section fills: nothing stops two simultaneous callers from both probing. In production they are never one at a time. Every caller that waited out the recovery timeout arrives in the same instant, and each one that gets through is another request against a dependency that has only just come back.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

class NaiveBreaker:
    """Half-open in name only: it never limits how many callers may probe."""
    def __init__(self, recovery_timeout: float, clock):
        self.state, self.opened_at = "open", clock()
        self.recovery_timeout, self.clock = recovery_timeout, clock

    async def call(self, operation):
        if self.state == "open" and self.clock() - self.opened_at >= self.recovery_timeout:
            self.state = "half_open"
        if self.state == "open":
            raise RuntimeError("circuit open")
        result = await operation()          # every half-open caller gets here
        self.state = "closed"
        return result

def test_the_stampede():
    async def scenario():
        now = [0.0]
        breaker = NaiveBreaker(recovery_timeout=10, clock=lambda: now[0])
        release = asyncio.Event()
        calls = 0

        async def recovering_dependency():
            nonlocal calls
            calls += 1
            await release.wait()            # hold the probe in flight
            return "ok"

        now[0] = 10.0                       # the timeout has just expired
        callers = [asyncio.create_task(breaker.call(recovering_dependency))
                   for _ in range(20)]
        await asyncio.sleep(0)              # every caller reaches admission
        in_flight = calls                   # counted while the probe is still running
        release.set()
        await asyncio.gather(*callers)
        return in_flight

    assert asyncio.run(scenario()) == 20    # 20 probes hit a dependency that just came back

def test_an_instant_fake_hides_the_race():
    async def scenario():
        now = [0.0]
        breaker = NaiveBreaker(recovery_timeout=10, clock=lambda: now[0])
        seen = []

        async def instant_dependency():
            seen.append(breaker.state)      # no await: returns at once
            return "ok"

        now[0] = 10.0
        await asyncio.gather(*(breaker.call(instant_dependency) for _ in range(20)))
        return seen

    # The first caller closes the breaker before the second one checks.
    assert asyncio.run(scenario()) == ["half_open"] + ["closed"] * 19`,
      explanation:
        "NaiveBreaker moves to half_open when the timeout expires but never records that a probe is under way, so every caller that checks before the first probe finishes is admitted. The first test holds each call inside the dependency with an asyncio.Event, lets all 20 callers reach admission with one asyncio.sleep(0), and counts the calls while the probe is still in flight: 20. The second test uses a fake dependency that returns at once, and it shows why that fake hides the bug. With no await inside the call, the first caller runs to completion and closes the breaker before the second caller even checks, so the probes never overlap.",
    },
    {
      type: "text",
      content:
        "Why the test holds the probe in flight. A stampede only happens while a probe is running, so a test has to create that window and look inside it. The Event keeps every call inside the dependency until the test sets it. asyncio.sleep(0) yields once, which is enough for all 20 tasks to run up to their first await: each passes admission and enters the dependency or is rejected. Count the downstream calls at that point, before release.set(). A breaker that admits one probe shows 1; NaiveBreaker shows 20. Two tempting shortcuts both fail. A fake that returns immediately never leaves a probe in flight, so a correct breaker and a broken one make the same calls, as the second test shows. A fake that sleeps for real (asyncio.sleep(0.01)) makes the callers overlap only if the timing works out: the test gets slower, depends on the machine, and proves nothing on a loaded CI runner.",
    },
    {
      type: "text",
      content:
        "Check and claim are one step. Admission is two operations: the check (is a probe in flight?) and the claim (I am the probe). If anything can run between them, two callers can both pass the check before either claims, and both probe. On a single asyncio event loop, code between two awaits runs without interruption, so the rule is simply that there is no await between the check and the claim; the claim must happen before the probe call is awaited. With threads there is no such guarantee, because the interpreter can switch threads between any two bytecodes. The decision then needs a threading.Lock, held for the check and the claim only and never across the call itself.",
    },
    {
      type: "code",
      language: "python",
      code: `import threading

class ProbeSlot:
    """At most one probe in flight, shared by threads."""
    def __init__(self):
        self._lock = threading.Lock()
        self.taken = False

    def try_claim(self) -> bool:
        with self._lock:                    # held for the decision only
            if self.taken:
                return False
            self.taken = True               # check and claim: one indivisible step
            return True

    def release(self) -> None:
        with self._lock:
            self.taken = False

def test_twenty_threads_one_claim():
    slot = ProbeSlot()
    start = threading.Barrier(20)
    claimed = []

    def caller():
        start.wait()                        # all 20 decide at the same moment
        claimed.append(slot.try_claim())

    threads = [threading.Thread(target=caller) for _ in range(20)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert claimed.count(True) == 1 and claimed.count(False) == 19`,
      explanation:
        "The lock makes the check and the claim indivisible across threads. The Barrier releases all 20 threads at once, and exactly one claim succeeds however they are scheduled. The lock is released before anyone calls the dependency: holding it across the call would turn rejection into waiting, which is the mistake in the warning below. In the asyncio challenge you need no lock at all, only the same two lines with no await between them.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Holding an asyncio.Lock across the probe does not fix the stampede; it only staggers it. The other 19 callers queue behind the lock and then call the dependency one after another. Callers that arrive during a probe should be rejected immediately (fail fast), not queued.",
    },
    {
      type: "text",
      content:
        "Releasing the probe slot. Claiming the slot is half the job; every probe must give it back, however it ends. A success closes the breaker and a counted failure reopens it, and both are easy to remember. The cases that get missed are the others: a probe that is cancelled (its caller timed out or shut down) and a probe that fails with an error that does not count against the dependency's health, such as a rejected malformed request. If the slot is released only on the success and failure paths, either case leaves the breaker half-open with a probe marked in flight that no longer exists, and from then on every caller is rejected. Release the slot in a finally block. Catching Exception is not enough: asyncio.CancelledError is a BaseException.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import pytest

class ProbeSlot:
    """At most one probe in flight on one event loop: no lock needed."""
    def __init__(self):
        self.taken = False

    def try_claim(self) -> bool:
        if self.taken:
            return False
        self.taken = True                   # no await between the check and the claim
        return True

    def release(self) -> None:
        self.taken = False

async def run_probe(slot: ProbeSlot, operation):
    """Run a claimed probe and give the slot back however it ends."""
    try:
        return await operation()
    finally:
        slot.release()                      # success, failure, ignored error or cancellation

def test_a_cancelled_probe_releases_the_slot():
    async def scenario():
        slot = ProbeSlot()
        assert slot.try_claim()
        probe = asyncio.create_task(run_probe(slot, asyncio.Event().wait))  # never finishes
        await asyncio.sleep(0)
        probe.cancel()                      # the caller gave up
        with pytest.raises(asyncio.CancelledError):
            await probe
        return slot.try_claim()

    assert asyncio.run(scenario())          # the next caller can probe

def test_an_error_that_does_not_count_still_releases_the_slot():
    async def bad_request():
        raise ValueError("malformed request")   # the caller's fault, not the dependency's

    async def scenario():
        slot = ProbeSlot()
        assert slot.try_claim()
        with pytest.raises(ValueError):
            await run_probe(slot, bad_request)
        return slot.try_claim()

    assert asyncio.run(scenario())`,
      explanation:
        "run_probe() releases the slot in finally, so the slot comes back after a success, a failure, an error the breaker ignores, or a cancellation. The first test cancels a probe that would otherwise wait forever and checks that the next caller can claim the slot. The second uses an error the breaker would not count against the dependency. Move the release into the success path and both tests fail: the slot stays taken, and in a breaker that means every later caller is rejected.",
    },

    // 2. Deadline budget
    {
      type: "text",
      content:
        "2. Deadline propagation with a remaining budget. A request has 800 ms in total. Validation takes 50 ms and the database lookup 150 ms; the propagation model then runs for 400 ms and fails. 200 ms remain. A retry that typically takes 500 ms cannot finish in time, so starting it only wastes capacity on a dependency that is already struggling. Out of Time: Deadlines, Consistency, and Concurrency Limits passed deadlines between services; this adds the check before each attempt.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import pytest

class DeadlineExceeded(Exception):
    pass

async def call_within_deadline(operation, deadline: float, clock,
                               expected_seconds: float, attempts: int = 3):
    for _ in range(attempts):
        remaining = deadline - clock()
        if remaining < expected_seconds:     # this attempt cannot finish in time
            raise DeadlineExceeded(f"{remaining:.3f}s left, an attempt needs {expected_seconds}s")
        try:
            async with asyncio.timeout(remaining):
                return await operation()
        except ConnectionError:
            continue
    raise DeadlineExceeded("attempts exhausted")

def test_no_retry_that_cannot_fit():
    now = [0.0]
    deadline = 0.800                         # the caller's whole budget
    calls = []

    async def propagation_model():
        calls.append(now[0])
        now[0] += 0.400                      # it takes 400 ms, then fails
        raise ConnectionError("model crashed")

    now[0] = 0.200                           # validation 50 ms + database 150 ms
    with pytest.raises(DeadlineExceeded, match="0.200s left"):
        asyncio.run(call_within_deadline(propagation_model, deadline,
                                         clock=lambda: now[0], expected_seconds=0.5))
    assert calls == [0.200]                  # the 500 ms retry was never started`,
      explanation:
        "The fake clock lets the test spend exactly 200 ms before the call and 400 ms inside it. The function refuses the retry because 0.2 s is less than the 0.5 s an attempt needs, and the recorded calls prove it never started. Independent per-service timeouts that ignore the caller's budget are how a request with an 800 ms deadline ends up taking 3 seconds.",
    },

    // 3. Failure detection
    {
      type: "text",
      content:
        "3. Failure detection and false positives. Slow is not dead. Slow Is Not Down used a fixed 15-second suspicion threshold. A fixed threshold is wrong for someone: too short for a worker on a congested link, too long for one that normally reports every 100 ms. An adaptive detector compares the current silence with each worker's own recent intervals. Production systems use the same idea with more statistics, for example the phi accrual detector used by Cassandra and Akka.",
    },
    {
      type: "code",
      language: "python",
      code: `from collections import deque

class AdaptiveDetector:
    """Suspect a worker when silence exceeds a multiple of its usual interval."""
    def __init__(self, clock, multiplier: float = 4.0, minimum: float = 0.2, window: int = 20):
        self.clock, self.multiplier, self.minimum = clock, multiplier, minimum
        self.intervals: deque[float] = deque(maxlen=window)
        self.last: float | None = None

    def heartbeat(self) -> None:
        now = self.clock()
        if self.last is not None:
            self.intervals.append(now - self.last)
        self.last = now

    def suspected(self) -> bool:
        if self.last is None or not self.intervals:
            return False
        usual = sum(self.intervals) / len(self.intervals)
        return self.clock() - self.last > max(self.minimum, self.multiplier * usual)

def beats(detector, now, every: float, count: int) -> None:
    for _ in range(count):
        now[0] += every
        detector.heartbeat()

def test_short_delay_is_tolerated_and_long_silence_is_not():
    now = [0.0]
    detector = AdaptiveDetector(clock=lambda: now[0])
    beats(detector, now, every=0.1, count=10)          # healthy: every 100 ms

    now[0] += 0.3
    assert not detector.suspected()                    # a 300 ms hiccup
    now[0] += 1.2
    assert detector.suspected()                        # 1.5 s of silence

def test_a_slow_link_is_judged_by_its_own_rhythm():
    now = [0.0]
    detector = AdaptiveDetector(clock=lambda: now[0])
    beats(detector, now, every=0.4, count=10)          # a congested link, but steady
    now[0] += 0.5
    assert not detector.suspected()                    # a fixed 300 ms timeout would flag it`,
      explanation:
        "Brief scenario: heartbeats every 100 ms, then a 300 ms gap (tolerated) and a 1.5 s silence (suspected). The second test is the false positive a fixed 300 ms timeout would produce: a steady but slow link that reports every 400 ms. The documented threshold here is \"4 times the usual interval, and at least 200 ms\". Write the threshold down and test both sides of it.",
    },

    // 4. Reconciliation
    {
      type: "text",
      content:
        "4. Reconciliation after a partition. During a partition both sides may keep accepting writes. Reconnecting does not make their data agree. The Missing Dispatches refused to guess when versions tied. The alternative is a documented, deterministic policy plus an audit trail, so that every node picks the same winner and nobody's update disappears without a record.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass

@dataclass(frozen=True)
class Versioned:
    value: str
    version: int
    replica: str

def reconcile(a: Versioned, b: Versioned, audit: list[dict]) -> Versioned:
    if a == b:
        return a
    # Policy: higher version wins; on a tie, the higher replica id wins. Arbitrary but fixed.
    winner, loser = sorted((a, b), key=lambda r: (r.version, r.replica), reverse=True)
    if a.version == b.version:
        audit.append({"kept": winner, "discarded": loser, "reason": "concurrent update"})
    return winner

def test_partition_conflict_is_deterministic_and_audited():
    east = Versioned("frequency 14.074", version=6, replica="east")
    west = Versioned("frequency 14.076", version=6, replica="west")
    audit_1, audit_2 = [], []

    assert reconcile(east, west, audit_1) == reconcile(west, east, audit_2) == west
    assert audit_1 == audit_2 == [{"kept": west, "discarded": east, "reason": "concurrent update"}]

def test_a_newer_version_wins_without_an_audit_entry():
    audit = []
    newer = Versioned("b", version=7, replica="east")
    assert reconcile(Versioned("a", 6, "west"), newer, audit) == newer and audit == []`,
      explanation:
        "Determinism means the result does not depend on which replica runs the merge: reconcile(east, west) and reconcile(west, east) both keep west and record the same audit entry. The policy deliberately avoids wall-clock timestamps, which clock skew makes unreliable (Recovery Is the Normal Path). An audit entry is written only for a genuine conflict, not for an ordinary newer version.",
    },

    // 5. Event-loop lag
    {
      type: "text",
      content:
        "5. Event-loop starvation. async def does not make code non-blocking. A coroutine that calls time.sleep(2), a synchronous HTTP client, or a heavy JSON parse freezes every other coroutine on the loop. CPU and memory look normal, yet the service stops answering. The measurement is simple: schedule a heartbeat every 50 ms and record how late it wakes up.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import time

async def worst_loop_lag(interval: float, duration: float) -> float:
    loop = asyncio.get_running_loop()
    worst, end = 0.0, loop.time() + duration
    while loop.time() < end:
        expected = loop.time() + interval
        await asyncio.sleep(interval)
        worst = max(worst, loop.time() - expected)   # how late did we wake up?
    return worst

async def blocking_handler():
    time.sleep(0.3)                                  # blocks the whole event loop

async def friendly_handler():
    await asyncio.to_thread(time.sleep, 0.3)         # blocks only a worker thread

async def lag_during(handler) -> float:
    lag, _ = await asyncio.gather(worst_loop_lag(0.05, 0.5), handler())
    return lag

def test_blocking_call_starves_the_loop():
    assert asyncio.run(lag_during(blocking_handler)) >= 0.25

def test_to_thread_keeps_the_loop_responsive():
    assert asyncio.run(lag_during(friendly_handler)) < 0.1`,
      explanation:
        "The heartbeat wakes at least 250 ms late while time.sleep(0.3) holds the loop, and stays under 100 ms late when the same sleep runs through asyncio.to_thread(). The same probe works in production as a loop-lag metric; asyncio's debug mode (PYTHONASYNCIODEBUG=1) also logs callbacks that take longer than 100 ms.",
    },

    // 6. to_thread
    {
      type: "text",
      content:
        "6. asyncio.to_thread() and context. to_thread: Don't Block the Trail covered the basics. Two details matter during recovery. First, to_thread copies the current contextvars context into the worker thread, so request IDs still appear in logs from synchronous code, but changes made inside the thread do not flow back. Second, cancelling the awaiting coroutine does not stop the thread: the blocking function runs to completion.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import threading
import time
from contextvars import ContextVar

import pytest

request_id: ContextVar[str] = ContextVar("request_id", default="-")

def blocking_lookup(finished: threading.Event) -> str:
    seen = request_id.get()                  # the caller's context was copied in
    time.sleep(0.1)
    request_id.set("changed-in-thread")      # stays in the thread's copy
    finished.set()
    return seen

async def handle_request(identifier: str) -> str:
    token = request_id.set(identifier)
    try:
        return await asyncio.to_thread(blocking_lookup, threading.Event())
    finally:
        request_id.reset(token)

def test_each_request_sees_its_own_id_in_the_thread():
    async def scenario():
        ids = [f"request-{i}" for i in range(20)]
        results = await asyncio.gather(*(handle_request(i) for i in ids))
        return ids, results, request_id.get()
    ids, results, after = asyncio.run(scenario())
    assert results == ids
    assert after == "-"                      # nothing flowed back out

def test_cancelling_the_await_does_not_stop_the_thread():
    finished = threading.Event()

    async def scenario():
        task = asyncio.create_task(asyncio.to_thread(blocking_lookup, finished))
        await asyncio.sleep(0.01)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        return finished.is_set()

    assert asyncio.run(scenario()) is False  # the caller gave up immediately ...
    assert finished.wait(timeout=1)          # ... but the thread ran to completion`,
      explanation:
        "Twenty concurrent requests each see their own ID inside the thread, and the outer context is unchanged afterwards. The second test cancels the caller after 10 ms; the thread still finishes 100 ms later. Abandoned threads keep consuming the default executor's limited workers, so a timeout around to_thread does not free capacity. Because of the GIL, to_thread helps with blocking I/O, not CPU-bound Python.",
    },

    // 7. Leaks
    {
      type: "text",
      content:
        "7. Detecting async resource leaks. asyncio.create_task(monitor_connection()) with nobody holding the task is a leak waiting to happen: it outlives the component that started it, keeps connections open, and accumulates under traffic. The fix is ownership: the component that creates tasks tracks them and cancels and awaits them on shutdown. The test starts the component, stops it, and checks that every task it created is done.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

class ConnectionMonitor:
    def __init__(self, leaky: bool = False):
        self.owned: set[asyncio.Task] = set()
        self.started: list[asyncio.Task] = []      # kept for the test to inspect
        self.leaky = leaky

    def start(self, connections: int) -> None:
        for number in range(connections):
            task = asyncio.create_task(self._watch(number))
            self.started.append(task)
            if not (self.leaky and number == 0):   # the bug: one task is never tracked
                self.owned.add(task)
                task.add_done_callback(self.owned.discard)

    async def _watch(self, number: int) -> None:
        while True:
            await asyncio.sleep(0.01)

    async def stop(self) -> None:
        tasks = list(self.owned)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

async def still_running_after_stop(monitor: ConnectionMonitor) -> int:
    monitor.start(connections=3)
    await asyncio.sleep(0.02)
    await monitor.stop()
    running = [task for task in monitor.started if not task.done()]
    for task in running:                           # tidy up so the test itself does not leak
        task.cancel()
    await asyncio.gather(*running, return_exceptions=True)
    return len(running)

def test_stop_finishes_every_owned_task():
    assert asyncio.run(still_running_after_stop(ConnectionMonitor())) == 0

def test_an_untracked_task_is_detected():
    assert asyncio.run(still_running_after_stop(ConnectionMonitor(leaky=True))) == 1`,
      explanation:
        "Track the tasks you created, not asyncio.all_tasks(), which also includes the test's own tasks and anything other libraries started. The leaky variant forgets to track one task, and the test reports exactly one still running after stop(). For TaskGroup-based code, the group already gives you this guarantee: it does not exit until every child has finished (TaskGroup: The Posse Stays Together covers what happens when a child refuses to).",
    },

    // 8. AsyncMock sequences
    {
      type: "text",
      content:
        "8. AsyncMock side_effect sequences. Recovery code is mostly about what happens on the second and third attempt. Give side_effect a list and each await returns or raises the next item, which scripts a whole failure sequence in one line.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from unittest.mock import AsyncMock

import pytest

async def call_with_retries(dependency, attempts: int = 3):
    for attempt in range(1, attempts + 1):
        try:
            return await dependency()
        except TimeoutError:
            if attempt == attempts:
                raise

def test_succeeds_on_the_third_attempt():
    dependency = AsyncMock(side_effect=[TimeoutError("slow"), TimeoutError("slow"),
                                        {"status": "ok"}])
    assert asyncio.run(call_with_retries(dependency)) == {"status": "ok"}
    assert dependency.await_count == 3

def test_the_last_failure_propagates():
    dependency = AsyncMock(side_effect=[TimeoutError("slow")] * 3)
    with pytest.raises(TimeoutError):
        asyncio.run(call_with_retries(dependency))
    assert dependency.await_count == 3`,
      explanation:
        "Assert the await count as well as the result: a retry loop that gives up early or retries too often fails one of these. Exceptions in the list are raised; other values are returned.",
    },

    // 9. StrEnum
    {
      type: "text",
      content:
        "9. enum.StrEnum for state machines. Python 3.11's StrEnum gives named states that are also real strings, so they compare equal to \"open\", format cleanly in logs, and serialize to JSON without conversion. A typo such as \"halfopen\" becomes an error at the boundary instead of a silent new state.",
    },
    {
      type: "code",
      language: "python",
      code: `from enum import StrEnum

import pytest

class BreakerStatus(StrEnum):
    CLOSED = "closed"
    OPEN = "open"
    HALF_OPEN = "half-open"

ALLOWED = {
    BreakerStatus.CLOSED: {BreakerStatus.OPEN},
    BreakerStatus.OPEN: {BreakerStatus.HALF_OPEN},
    BreakerStatus.HALF_OPEN: {BreakerStatus.CLOSED, BreakerStatus.OPEN},
}

class InvalidTransition(Exception):
    pass

def transition(current: BreakerStatus, new: BreakerStatus) -> BreakerStatus:
    if new not in ALLOWED[current]:
        raise InvalidTransition(f"{current} -> {new}")
    return new

def test_strenum_values_are_strings():
    assert BreakerStatus.HALF_OPEN == "half-open"
    assert f"state={BreakerStatus.OPEN}" == "state=open"

def test_external_input_is_validated():
    assert BreakerStatus("open") is BreakerStatus.OPEN
    with pytest.raises(ValueError):
        BreakerStatus("halfopen")                     # a typo from a config file

@pytest.mark.parametrize("current, new", [(c, n) for c, targets in ALLOWED.items() for n in targets])
def test_every_permitted_transition(current, new):
    assert transition(current, new) == new

def test_the_enum_alone_does_not_stop_a_bad_transition():
    with pytest.raises(InvalidTransition):
        transition(BreakerStatus.CLOSED, BreakerStatus.HALF_OPEN)`,
      explanation:
        "BreakerStatus(\"halfopen\") raises ValueError, which is how external input (a config file, an admin API) gets validated. The last test is the important caveat: an enum names the states but does not know which transitions are legal. Keep the transition table explicit and test every permitted edge, plus at least one forbidden one.",
    },

    // Recap
    {
      type: "text",
      content:
        "RECAP FROM EARLIER MODULES. Three more topics from these briefs are already covered elsewhere. Graceful degradation vs fail-closed: a propagation dashboard may show its last forecast with a stale-data warning, but a payment authorization must not approve against a stale balance (Fail Closed or Degrade Gracefully?). Retry-induced duplicate writes: the server committed, the response was lost, the client retried; a stable idempotency key, a unique constraint, and rejecting the same key with a different payload prevent a second effect (Duplicate Writes: The Phantom POST and The Success Nobody Heard About). TaskGroup failures: when one child raises, the group cancels the rest, waits for their cleanup, and raises an ExceptionGroup, so a main() written around a TaskGroup never returns normally after a failure (TaskGroup: The Posse Stays Together).",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Waiting on an asyncio.Condition (Wait for the Signal) is also a cancellation point. A task cancelled inside condition.wait_for() re-acquires the lock before CancelledError propagates, so the async with block still releases it cleanly. Include a cancelled waiter in your coordination tests.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: The Half-Open Stampede, a graded challenge in the Proving Grounds. Implement AsyncCircuitBreaker.call() with CLOSED, OPEN, and HALF_OPEN states and an injected clock. Required behavior: three consecutive failures open the breaker; a request while open fails immediately without calling the dependency; after the recovery timeout exactly one probe is admitted; a successful probe closes the breaker; a failed probe reopens it and restarts the timeout; and when 20 requests arrive together after the timeout, only one reaches the dependency while the other 19 are rejected. One hidden test checks that a custom threshold and timeout are honored across several recovery windows.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus (not graded): decide which exceptions should count as dependency failures. A ValueError from validating the caller's own input says nothing about the dependency's health and probably should not trip the breaker. Add an exclude parameter and test both kinds.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: Your FastAPI application becomes unresponsive under moderate traffic, but CPU and memory look normal. What would you investigate? Event-loop blocking (measure loop lag; look for synchronous calls inside async handlers), connection-pool exhaustion, dependency latency, and tasks waiting indefinitely on locks or semaphores. Inspect active task stacks to tell blocking code from slow awaits, and check timeouts and whether cancelled requests release their resources. Then reproduce it with concurrent requests and verify the fix with loop lag, active-task counts, and latency. Follow-up from November 10: a client times out and retries a POST. Why is checking whether the idempotency key exists before inserting not enough? Two concurrent requests can both see that it does not exist; only a unique constraint enforces it atomically.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Recovery is a workload of its own, and failure recovery is itself a concurrency problem. When a dependency returns, waiting requests, retries, and probes can overwhelm it again. A system that survives an outage but collapses during recovery is not resilient yet.",
    },
  ],
  simulationId: "sim-recovery-stampede-01",
  quizId: "quiz-recovery-stampede-01",
  codingChallengeId: "challenge-half-open-stampede",
  tags: [
    "circuit-breaker",
    "recovery",
    "failure-detection",
    "asyncio",
    "contextvars",
    "resource-leaks",
    "state-machine",
  ],
  published: true,
  version: 1,
});
