import { LessonSchema } from "../../schemas/lesson";

export const toThreadLesson = LessonSchema.parse({
  id: "lesson-to-thread",
  slug: "to-thread",
  title: "to_thread: Don't Block the Trail",
  summary:
    "Keep the event loop responsive by moving blocking synchronous calls into worker threads, and know what cancellation can't stop.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-to-thread",
  estimatedMinutes: 35,
  learningObjectives: [
    "Recognize blocking calls that stall an asyncio event loop",
    "Offload blocking I/O with asyncio.to_thread",
    "Explain why cancelling the awaiter does not stop the thread",
    "Account for the default thread pool's limited size",
  ],
  prerequisites: ["Python 3.9+", "async/await fundamentals"],
  content: [
    {
      type: "text",
      content:
        "The Legacy Ledger. The trail's account service is written with asyncio, but every balance it shows comes from a twenty-year-old ledger driver that is plain synchronous code. An asyncio event loop runs one piece of Python at a time, and its scheduling is cooperative: a coroutine runs until it reaches an await that has to wait, and only then can the loop run something else. A synchronous call such as time.sleep, a blocking file read or that ledger driver never yields. While it runs, the loop is held hostage: heartbeats stop, and every other request on that loop waits.",
    },
    {
      type: "code",
      language: "python",
      code: `import time


def legacy_read(account, timeout=5.0):
    time.sleep(2)  # the blocking driver
    return f"ledger {account}"


async def handler_bad(account):
    # Stalls the whole loop for 2 s.
    return legacy_read(account)`,
      explanation:
        "Executable. Declaring the handler async does not make the work inside it non-blocking: legacy_read() runs on the event loop thread, and nothing else on the loop can run for those two seconds.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

from blocking import legacy_read


async def handler(account):
    # Pass the function and its arguments,
    # not legacy_read(account).
    return await asyncio.to_thread(
        legacy_read, account, timeout=5.0
    )`,
      explanation:
        "Executable. asyncio.to_thread(func, *args, **kwargs) calls func(*args, **kwargs) in a worker thread from the loop's default executor and awaits the result, so other coroutines keep running. Pass the function itself; writing to_thread(legacy_read(account)) would run the blocking call on the loop first. to_thread() returns a coroutine, and nothing is handed to a thread until it is awaited or wrapped in a task. Available since Python 3.9.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Cancelling the coroutine that awaits to_thread stops the call only while it is still queued, waiting for a free worker. Once a worker thread has started it, Python cannot interrupt it: the call runs to completion, side effects included, and its result is discarded.",
    },
    {
      type: "text",
      content:
        "1. What cancellation and timeouts can and can't do. Cancelling the awaiter ends the wait, not the work. The same holds for a caller's timeout such as asyncio.wait_for(asyncio.to_thread(...), 2) or, from Python 3.11, asyncio.timeout(): the caller stops waiting after two seconds, but a read already running keeps going and may still write to the ledger after the caller has reported a timeout. Only an operation-level timeout, one the blocking code itself enforces, like a driver's own timeout argument, actually ends the work. Cooperative cancellation is the other tool: pass the function a threading.Event and have it check the event between steps and stop early. It only helps code written to check; a legacy driver in the middle of one call cannot be asked to stop.",
    },
    {
      type: "text",
      content:
        "to_thread inside a TaskGroup (Python 3.11+, from TaskGroup: The Posse Stays Together) has the same limit. If a sibling fails, the group cancels the task awaiting to_thread and can exit while the thread is still running: the group owns the task, not the thread. Design blocking work so that finishing after nobody is waiting is safe, for example by making its writes idempotent.",
    },
    {
      type: "text",
      content:
        "2. Pool capacity: bounded workers, unbounded queue. Every to_thread call in the process shares the loop's default executor, a ThreadPoolExecutor with min(32, CPU count + 4) worker threads. The workers are bounded; the queue in front of them is not. When every worker is busy, new calls wait in that queue without limit, so a slow ledger does not fail loudly, it just makes every to_thread caller slower, including unrelated ones. Bounding workers limits how much runs at once; bounding submissions limits how much may wait, and that is what lets you refuse work early instead of letting latency grow without bound.",
    },
    {
      type: "text",
      content:
        "3. A dedicated pool, its lifetime, and bounded submissions. loop.run_in_executor(pool, func, *args) runs func in a pool you choose, so the legacy driver gets its own small pool and cannot starve other to_thread users. The pool is yours to manage: asyncio.run() shuts down the default executor, but a pool you create must be shut down by its owner, once, at shutdown. To add backpressure, count admissions: running plus waiting. When the count is full, refuse new work with a retryable error instead of queueing it. A semaphore makes the count, with one catch: if a caller is cancelled while its read runs, async with releases the slot, but the thread is still busy, so the client can admit more work than it can run. Keeping the bound through cancellation is the problem the Legacy Ledger challenge in the Proving Grounds asks you to solve.",
    },
    {
      type: "code",
      language: "python",
      code: `# Python 3.10+: asyncio.Semaphore binds to the running loop when first used.
import asyncio
from concurrent.futures import ThreadPoolExecutor


class LedgerBusy(Exception):
    """Too many reads are already running or waiting: try again later."""


class LedgerClient:
    """Owns a small pool for the legacy driver and bounds what may wait."""

    def __init__(self, read, workers: int = 4, max_waiting: int = 16):
        self._read = read
        self._pool = ThreadPoolExecutor(max_workers=workers,
                                        thread_name_prefix="ledger")
        self._admitted = asyncio.Semaphore(workers + max_waiting)

    async def read(self, account: str) -> str:
        if self._admitted.locked():         # every running and waiting slot taken
            raise LedgerBusy(account)       # shed instead of queueing forever
        async with self._admitted:
            loop = asyncio.get_running_loop()
            return await loop.run_in_executor(self._pool, self._read, account)

    def close(self) -> None:
        """Call once at shutdown; waits for reads already running."""
        self._pool.shutdown(wait=True)`,
      explanation:
        "Executable on Python 3.10+. LedgerClient owns a four-thread pool for the driver and admits at most workers + max_waiting reads; the next one raises LedgerBusy at once. close() shuts the pool down and waits for running reads. Note that run_in_executor does not copy context variables into the thread the way to_thread does, and that the admission count can drift when callers are cancelled, as described above.",
    },
    {
      type: "text",
      content:
        "4. Thread safety and choosing where work runs. A function you offload runs on another thread, at the same time as the loop and as other workers. Anything it shares must be safe for that: give each call its own connection, or guard a shared one with a threading.Lock. Never touch asyncio objects such as an asyncio.Event from the worker directly; ask the loop to do it with loop.call_soon_threadsafe(). to_thread copies the caller's context variables into the thread, so a request ID set in the handler still appears in the driver's log lines; the next lesson, ContextVars: Trace the Outlaws, explains how that works. As for where work belongs: I/O with an async library, await it directly; blocking I/O you cannot replace, to_thread or a dedicated pool; CPU-heavy pure-Python work, a process pool, because threads running Python code take turns on one interpreter.",
    },
    {
      type: "text",
      content:
        "5. Seeing it in production. Two numbers tell you whether offloading is working. Event-loop lag: a monitor coroutine sleeps for 100 ms and measures how late it wakes up; consistent lateness means something is still blocking the loop. Executor saturation: count running and waiting calls in the client that owns the pool, and alert when waiting stays above zero or LedgerBusy refusals climb.",
    },
    {
      type: "text",
      content:
        "6. Testing offloaded work. Start exploring with a heartbeat: tick every 100 ms while a 1-second read runs, once directly and once through to_thread. It is a demonstration, not a test, because the counts depend on timing and machine load. Automated tests need synchronization instead of sleeps. The fake read below waits on a threading.Event the test controls and signals the loop through call_soon_threadsafe, so the test knows exactly when the worker is running. Every wait has a one-second bound, and gates are released in finally blocks, so a broken implementation fails quickly and leaves no blocked thread behind. The tests form a matrix over the objectives: the loop stays responsive, errors reach the caller, cancelling the awaiter leaves running work running, queued work is cancelled, and a saturated pool queues and sheds.",
    },
    {
      type: "code",
      language: "python",
      code: `# Exploratory: timing-based, so the counts vary. Run it; don't assert on it.
import asyncio
import time


def legacy_read(account: str) -> str:
    time.sleep(1)
    return f"ledger {account}"


async def heartbeat(ticks: list) -> None:
    while True:
        ticks.append(time.monotonic())
        await asyncio.sleep(0.1)


async def measure(offload: bool) -> int:
    ticks: list = []
    beat = asyncio.ensure_future(heartbeat(ticks))
    await asyncio.sleep(0)                  # let the first tick happen
    if offload:
        await asyncio.to_thread(legacy_read, "A-17")
    else:
        legacy_read("A-17")                 # the loop can't tick until it returns
    beat.cancel()
    return len(ticks)


if __name__ == "__main__":
    print("blocking: ", asyncio.run(measure(offload=False)), "ticks")   # about 1
    print("offloaded:", asyncio.run(measure(offload=True)), "ticks")    # about 10`,
      explanation:
        "Exploratory, Python 3.9+. Run it to see the difference: about 1 tick while the read blocks the loop, about 10 while it runs in a thread. Don't assert on these numbers in CI.",
    },
    {
      type: "code",
      language: "python",
      code: `# Deterministic tests: threading.Event gates instead of sleeps, a bound on
# every wait, and cleanup in finally so no worker thread is left blocked.
import asyncio
import threading
from concurrent.futures import ThreadPoolExecutor

import pytest

from pool import LedgerBusy, LedgerClient

LIMIT = 1.0                                 # seconds; a hang fails, not blocks


class GatedRead:
    """A blocking read that waits for release and reports to the loop."""

    def __init__(self, loop: asyncio.AbstractEventLoop):
        self.loop, self.release = loop, threading.Event()
        self.started, self.finished = asyncio.Event(), threading.Event()
        self.calls = []

    def __call__(self, account: str) -> str:
        self.calls.append(account)
        self.loop.call_soon_threadsafe(self.started.set)   # thread-safe signal
        self.release.wait(LIMIT)            # a blocked loop fails plainly
        self.finished.set()
        return f"ledger {account}"


def test_the_loop_runs_while_the_read_blocks():
    async def scenario():
        read = GatedRead(asyncio.get_running_loop())
        task = asyncio.ensure_future(asyncio.to_thread(read, "A-17"))
        try:
            await asyncio.wait_for(read.started.wait(), LIMIT)
            assert not task.done()          # the worker is blocked, the loop is not
        finally:
            read.release.set()
        return await asyncio.wait_for(task, LIMIT)
    assert asyncio.run(scenario()) == "ledger A-17"


def test_errors_reach_the_caller():
    def broken(account: str) -> str:
        raise KeyError(account)

    async def scenario():
        return await asyncio.wait_for(asyncio.to_thread(broken, "A-17"), LIMIT)
    with pytest.raises(KeyError, match="A-17"):
        asyncio.run(scenario())


def test_cancelling_the_awaiter_does_not_stop_running_work():
    async def scenario():
        read = GatedRead(asyncio.get_running_loop())
        task = asyncio.ensure_future(asyncio.to_thread(read, "A-17"))
        await asyncio.wait_for(read.started.wait(), LIMIT)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task                      # the awaiter is cancelled at once
        assert not read.finished.is_set()   # but the worker is still running
        read.release.set()
        return read
    read = asyncio.run(scenario())
    assert read.finished.wait(LIMIT)        # and it ran to the end anyway


def test_queued_work_is_cancelled_but_running_work_is_not():
    pool = ThreadPoolExecutor(max_workers=1)

    async def scenario():
        loop = asyncio.get_running_loop()
        read = GatedRead(loop)
        running = loop.run_in_executor(pool, read, "running")
        queued = loop.run_in_executor(pool, read, "queued")
        try:
            await asyncio.wait_for(read.started.wait(), LIMIT)
            queued.cancel()                 # still in the pool's queue
            running.cancel()                # already in a worker thread
            await asyncio.sleep(0)          # the pool hears about it next turn
        finally:
            read.release.set()
        return read
    try:
        read = asyncio.run(scenario())
    finally:
        pool.shutdown(wait=True)
    assert read.calls == ["running"]        # the queued read never started


def test_a_saturated_pool_queues_new_work():
    async def scenario():
        loop = asyncio.get_running_loop()
        first, second = GatedRead(loop), GatedRead(loop)
        client = LedgerClient(first, workers=1, max_waiting=1)
        try:
            busy = asyncio.ensure_future(client.read("A-1"))
            await asyncio.wait_for(first.started.wait(), LIMIT)
            waiting = asyncio.ensure_future(client.read("A-2"))
            await asyncio.sleep(0)
            assert first.calls == ["A-1"]   # A-2 waits: the only worker is busy
            with pytest.raises(LedgerBusy):
                await client.read("A-3")    # running + waiting is full: shed it
        finally:
            first.release.set()
        results = await asyncio.wait_for(asyncio.gather(busy, waiting), LIMIT)
        client.close()
        return results
    assert asyncio.run(scenario()) == ["ledger A-1", "ledger A-2"]`,
      explanation:
        "Deterministic pytest tests, Python 3.10+. GatedRead blocks until the test releases it and reports through call_soon_threadsafe. The cancellation test checks three moments separately: the awaiter is cancelled at once, the worker has not finished, and it does finish once released. In the queued test, the sleep(0) gives the loop one turn to pass the cancellation to the pool before the worker is released. Using the default pool instead of LedgerClient's own, or calling the driver on the loop, fails these tests.",
    },
    {
      type: "text",
      content:
        "7. Debrief. async def does not make blocking code non-blocking; to_thread moves it to a worker so the loop stays free. Cancellation and caller timeouts end the wait, not running work, which can keep producing side effects. Threads are a bounded pool with an unbounded queue in front, so give heavy blocking work its own pool, bound what may wait, and watch loop lag and saturation. Tests use events and bounds, never sleeps, to prove responsiveness and cancellation behavior.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Offloading moves the wait, not the work's lifetime. A thread you start finishes on its own schedule, so bound how many can run and wait, and make what they do safe to complete after nobody is listening.",
    },
  ],
  simulationId: "sim-to-thread",
  quizId: "quiz-to-thread",
  tags: ["asyncio", "threads", "blocking-io", "cancellation"],
  published: true,
});
