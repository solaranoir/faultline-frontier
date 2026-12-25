import { LessonSchema } from "../../schemas/lesson";

/** Issue 324: the AsyncExitStack section of Redundancy Is Not Resilience, expanded into its own lesson. */
export const closeEveryGateLesson = LessonSchema.parse({
  id: "lesson-close-every-gate",
  slug: "close-every-gate",
  title: "Close Every Gate: Dynamic Async Resource Management with AsyncExitStack",
  summary:
    "The repair job opens one connection per shard, and how many shards there are is only known at runtime. Use AsyncExitStack to own them: reverse-order cleanup, a failed open that closes only what opened, work that fails or is cancelled, a close that fails, and handing ownership to the caller.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-close-every-gate",
  estimatedMinutes: 30,
  learningObjectives: [
    "Enter a runtime-determined number of async context managers and register cleanup callbacks on one AsyncExitStack.",
    "Predict cleanup order, and distinguish a resource that failed to open from the resources opened before it.",
    "Show that work failure, cancellation and a failing close all still close everything, and which exception the caller sees.",
    "Transfer ownership of open resources to a caller with pop_all() only after every one has opened.",
    "Test lifecycles with controlled fakes and AsyncMock await assertions.",
  ],
  prerequisites: [
    "TaskGroup: The Posse Stays Together",
    "Leave No Trace: pytest Fixtures and Resource Lifecycle",
    "No Taking It Back: Cancellation, Commit, and Rollback",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The repair job from The Missing Dispatches opens a connection to every shard it compares, and the number of shards comes from the cluster map at runtime. Nested async with blocks can't be written for a number you don't know yet. A list of manual __aenter__ calls leaks every connection opened before the one that fails. TaskGroup taught that a task owns its children; this lesson makes a block own its resources, whatever happens inside it.",
    },
    {
      type: "text",
      content:
        "1. One stack, many resources. AsyncExitStack.enter_async_context(cm) awaits cm.__aenter__() and, only if that succeeds, pushes cm.__aexit__ onto the stack. push_async_callback(fn, *args) pushes a plain coroutine function to run on exit. When the async with block ends, for any reason, the stack unwinds newest first: the last resource opened is the first closed, which matters whenever later resources depend on earlier ones. A callback registered first runs last, after every resource is closed.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextlib import AsyncExitStack


class Connection:
    """A controlled fake: logs every open and close, and fails where told to."""

    def __init__(self, name, log, fail_open=False, fail_close=False):
        self.name, self.log = name, log
        self.fail_open, self.fail_close = fail_open, fail_close

    async def __aenter__(self):
        await asyncio.sleep(0)
        if self.fail_open:
            raise ConnectionError(f"{self.name} refused")
        self.log.append(f"open {self.name}")
        return self

    async def __aexit__(self, exc_type, exc, tb):
        self.log.append(f"close {self.name}")
        if self.fail_close:
            raise OSError(f"{self.name} jammed")
        return False                             # never swallow the block's exception


async def query_shards(connections, log, work):
    async with AsyncExitStack() as stack:
        stack.push_async_callback(flush_metrics, log)       # registered first: runs last
        opened = [await stack.enter_async_context(c) for c in connections]
        return await work(opened)


async def flush_metrics(log):
    log.append("flush metrics")`,
      explanation:
        "Connection is a controlled fake: it logs opens and closes and fails where a test tells it to. query_shards registers flush_metrics first, so the metrics flush always comes after the last close, then enters every connection in order.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest
from gates import Connection, query_shards


async def count(opened):
    return len(opened)


def test_everything_closes_newest_first():
    log = []
    shards = [Connection(n, log) for n in ("db1", "db2", "db3")]
    assert asyncio.run(query_shards(shards, log, count)) == 3
    assert log == ["open db1", "open db2", "open db3",
                   "close db3", "close db2", "close db1", "flush metrics"]


def test_a_failed_open_closes_only_what_opened():
    log = []
    shards = [Connection("db1", log), Connection("db2", log), Connection("db3", log, fail_open=True)]
    with pytest.raises(ConnectionError):
        asyncio.run(query_shards(shards, log, count))
    assert log == ["open db1", "open db2", "close db2", "close db1", "flush metrics"]
    # db3 never opened, so its __aexit__ never runs: there is nothing of its to close.`,
      explanation:
        "Everything closes newest first, then the metrics flush. When db3 refuses, db2 and db1 close, but db3's __aexit__ never runs: a context manager whose __aenter__ raised was never pushed, and there's nothing of its own to close. If __aenter__ acquires something before it fails, releasing that is __aenter__'s own job.",
    },
    {
      type: "text",
      content:
        "2. Every way out. Three more exits matter. If the work raises, the stack closes everything and the work's exception propagates unchanged, the same object, so callers and tests can match it. If the task is cancelled, the CancelledError unwinds through the stack the same way, so cancellation never leaks a connection. And if a close itself raises, the stack still runs every remaining exit. The cleanup error propagates, with the work's original error preserved as its __context__, so neither is lost.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest
from gates import Connection, query_shards


def test_the_work_error_propagates_unchanged():
    log, error = [], ValueError("bad shard map")

    async def work(opened):
        raise error

    with pytest.raises(ValueError) as info:
        asyncio.run(query_shards([Connection("db1", log), Connection("db2", log)], log, work))
    assert info.value is error
    assert log[-3:] == ["close db2", "close db1", "flush metrics"]


def test_cancellation_still_closes_everything():
    log = []

    async def main():
        started = asyncio.Event()

        async def work(opened):
            started.set()
            await asyncio.Event().wait()

        task = asyncio.create_task(query_shards([Connection("db1", log), Connection("db2", log)], log, work))
        await started.wait()
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

    asyncio.run(main())
    assert log[-3:] == ["close db2", "close db1", "flush metrics"]


def test_a_failed_close_does_not_stop_the_others():
    log, error = [], ValueError("bad shard map")

    async def work(opened):
        raise error

    shards = [Connection("db1", log), Connection("db2", log, fail_close=True), Connection("db3", log)]
    with pytest.raises(OSError) as info:
        asyncio.run(query_shards(shards, log, work))
    assert log[-4:] == ["close db3", "close db2", "close db1", "flush metrics"]
    assert info.value.__context__ is error           # the original failure is kept, not lost`,
      explanation:
        "db2's close raises OSError, and db1 still closes and the flush still runs. The caller sees the OSError, and info.value.__context__ is the ValueError the work raised. An __aexit__ that returns True swallows the block's exception, which is why the fake returns False explicitly.",
    },
    {
      type: "text",
      content:
        "3. Handing ownership over. Sometimes one function opens the resources and another uses them. pop_all() moves every registered exit to a new stack and leaves the current one empty. Called as the last line inside the async with, it transfers ownership only once everything has opened: on success the caller receives a stack to close, and on failure the original stack closes what it opened before the error propagates. The caller never receives a half-open set.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextlib import AsyncExitStack
from unittest.mock import AsyncMock

import pytest
from gates import Connection


async def open_all(connections):
    """Return the open connections and a stack the caller now owns, or clean up and raise."""
    async with AsyncExitStack() as stack:
        opened = [await stack.enter_async_context(c) for c in connections]
        return opened, stack.pop_all()               # nothing closes here on success


def test_ownership_moves_to_the_caller_only_on_success():
    log = []

    async def main():
        opened, stack = await open_all([Connection("db1", log), Connection("db2", log)])
        assert log == ["open db1", "open db2"]
        async with stack:
            log.append("query")
        with pytest.raises(ConnectionError):
            await open_all([Connection("db3", log), Connection("db4", log, fail_open=True)])

    asyncio.run(main())
    assert log == ["open db1", "open db2", "query", "close db2", "close db1", "open db3", "close db3"]


def test_awaited_assertions_on_a_registered_callback():
    flush = AsyncMock()

    async def main():
        async with AsyncExitStack() as stack:
            stack.push_async_callback(flush, "shard metrics")
            flush.assert_not_awaited()               # registered, not run yet

    asyncio.run(main())
    flush.assert_awaited_once_with("shard metrics")  # awaited on exit, with its arguments`,
      explanation:
        "open_all returns the connections and the stack that owns them, and nothing closes until the caller's async with stack exits. When db4 refuses, db3 is closed inside open_all and the caller gets only the error. The AsyncMock test shows the awaited assertions on cleanup: the callback isn't awaited when registered, and is awaited exactly once, with its arguments, on exit.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Lifecycle tests need fakes that log and fail on command, not real databases. Assert the exact log: the order of opens and closes is the behaviour. Then add one test per exit path: success, failed open, failing work, cancellation and failing close.",
    },
    {
      type: "text",
      content:
        "20-MINUTE LAB: Close Every Gate, a graded challenge in the Proving Grounds. Implement open_gates(names, opener), which opens every gate or none and transfers ownership with pop_all(), and patrol(names, opener, work, audit), which opens the gates, runs the work and closes everything newest first on every exit path, with the audit awaited last. Names are validated before anything opens. Hidden tests cover cancellation, failing closes and the exception the caller sees.",
    },
    {
      type: "text",
      content:
        "4. Debrief. AsyncExitStack turns 'close everything I opened, in reverse, no matter what' into one async with. Its precise rules are worth testing: only successfully entered resources are exited, the work's exception passes through unchanged, cleanup errors chain instead of replacing silently, and pop_all() is the only way out with resources still open. The next lesson turns from resources to values derived from them, and when those values go stale.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: How do you open a variable number of async resources safely? Use contextlib.AsyncExitStack: enter each one with await stack.enter_async_context(cm) inside async with AsyncExitStack() as stack. If the third fails, the first two are closed in reverse order and the error propagates. Follow-up: what if a function opens them and its caller should own them? Return stack.pop_all() as the last step inside the block, so ownership moves only once all of them are open.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Whoever opens a resource owns its closing, on every path out. When the number of resources is decided at runtime, let one exit stack own them, and test each path with a fake that remembers.",
    },
  ],
  simulationId: "sim-close-every-gate",
  quizId: "quiz-close-every-gate",
  tags: ["asyncio", "context-managers", "resource-ownership", "cancellation", "python"],
  published: true,
  version: 1,
});
