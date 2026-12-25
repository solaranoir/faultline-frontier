import { LessonSchema } from "../../schemas/lesson";

export const taskGroupLesson = LessonSchema.parse({
  id: "lesson-taskgroup",
  slug: "taskgroup",
  title: "TaskGroup: The Posse Stays Together",
  summary:
    "Structured concurrency with asyncio.TaskGroup: related tasks start together, fail together, and clean up together.",
  category: "python",
  difficulty: "intermediate",
  estimatedMinutes: 45,
  version: 2,
  learningObjectives: [
    "Launch related coroutines with asyncio.TaskGroup",
    "Predict what happens to siblings when one child raises",
    "Handle failures with except* and ExceptionGroup",
    "Choose between TaskGroup and gather for partial-success workflows",
    "Test cancellation edge cases: external cancellation, children that never start, side effects that stay done, unowned tasks and swallowed cancellation",
  ],
  prerequisites: ["Python 3.11+", "async/await fundamentals"],
  content: [
    {
      type: "text",
      content:
        "Structured concurrency means every task has an owner, and no task outlives the block that started it. The problem it solves: a task started with a bare asyncio.create_task() can outlive the function that started it, fail with nobody looking at its exception, and leave its connections open after the caller has moved on. asyncio.TaskGroup (Python 3.11+) is the standard-library tool for this. Think of a posse: it rides out together, and nobody rides home until everyone is accounted for. The riders are concurrent, not parallel: one event loop on one thread interleaves them, switching only when a task reaches an await, so two tasks never run Python code at the same instant.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio


async def run(fetch_forecast, fetch_telemetry):
    async with asyncio.TaskGroup() as group:
        forecast = group.create_task(fetch_forecast())
        telemetry = group.create_task(fetch_telemetry())
    # Normal exit means no child raised. Each one either returned or was
    # cancelled on its own, in which case .result() raises CancelledError.
    return forecast.result(), telemetry.result()`,
      explanation:
        "Executable; pass in any two coroutine functions. The async with block does not exit until every task created with group.create_task() has finished. Leaving the block normally tells you no child raised an exception, which is not quite the same as both succeeding: a child cancelled on its own, without failing the group, also counts as finished, and calling .result() on it raises CancelledError.",
    },
    {
      type: "text",
      content:
        "1. What the group owns. The group owns exactly the tasks created with group.create_task(). A task started with asyncio.create_task() inside the async with block is not registered with the group: the group neither waits for it nor cancels it, and it can still be running after the block ends. Being inside the block is not what makes a task part of the posse; joining it is.",
    },
    {
      type: "text",
      content:
        "2. When a child fails. If fetch_forecast raises an ordinary exception, the group requests cancellation of every unfinished sibling, and of the code in the async with body, then waits until each has finished, including its cleanup. Only then does it raise an ExceptionGroup containing the failures. Cancelled siblings are not reported as errors. The group coordinates failure; it does not roll anything back. A sibling that already wrote a row or sent a request has done so, and the group cannot undo it. Accepting Work Isn't Finishing It: Breakers, Backpressure, and Concurrent Failures returns to cancellation and rollback later on the trail.",
    },
    {
      type: "text",
      content:
        "3. Cooperative cancellation. Cancelling a task is a request, not an interruption. task.cancel() marks the task, and the request is delivered as a CancelledError at the task's next await, its next cancellation point. A task in the middle of a loop with no await cannot be cancelled until it reaches one. When CancelledError arrives, the task should clean up and let it propagate. A task that catches it and carries on has ignored the request: it keeps working, the group keeps waiting for it, and the group still raises the original failure once it finally returns. The cancellation is also hidden from whoever asked for it, which breaks timeouts built on cancellation.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "If you catch CancelledError to clean up, re-raise it; better, put the cleanup in a finally block. Suppressing it is correct only in narrow cases, such as when your own code cancelled a task and is awaiting its end. Section 7 tests those edge cases.",
    },
    {
      type: "code",
      language: "python",
      code: `async def fetch_telemetry(stream, connection):
    try:
        return await stream.read_all()
    finally:
        # Entered on success, failure and cancellation. Entering is not
        # finishing: this await can itself fail or be cancelled.
        await connection.close()`,
      explanation:
        "Executable; stream and connection are any objects with these async methods. The finally block is entered whether read_all() returns, raises, or is cancelled. Entering it is not the same as completing it: close() awaits, so it can fail, or be interrupted if the task is cancelled again while it runs. Keep cleanup short, give it a timeout if it talks to the network, and test that it finished, not just that it began.",
    },
    {
      type: "text",
      content:
        "4. ExceptionGroup and except*. Concurrent work can fail in more than one way at once, so TaskGroup raises an ExceptionGroup: one exception that carries a list of others in .exceptions. It does this even when only one child failed. An except* clause matches the exceptions inside the group by type. Several except* clauses can run for one group, each receiving the matching exceptions as a smaller group. Whatever no clause matches propagates in a new ExceptionGroup. Groups can nest, for example when one TaskGroup runs inside another, and except* finds matching exceptions at any depth.",
    },
    {
      type: "code",
      language: "python",
      code: `import logging

from posse import run

log = logging.getLogger("posse")


async def main(fetch_forecast, fetch_telemetry):
    try:
        return await run(fetch_forecast, fetch_telemetry)
    except* ConnectionError as group:
        for exc in group.exceptions:
            log.warning("upstream failed: %s", exc)
    # A ValueError from a child is not matched: it leaves main() inside a
    # new ExceptionGroup, and so does every other unmatched failure.`,
      explanation:
        "Executable. If the forecast fails with ConnectionError, the clause logs it and main() returns None. If a child raises ValueError instead, the clause does not match and the caller receives ExceptionGroup([ValueError(...)]). group.exceptions holds only the matching exceptions.",
    },
    {
      type: "text",
      content:
        "5. Partial success, chosen deliberately. TaskGroup is all-or-nothing: one unexpected failure cancels everything else. asyncio.gather() without options is different again: it raises the first exception to the caller but does not cancel the other awaitables, which keep running with nobody watching. gather(..., return_exceptions=True) never raises for a child: every failure comes back as a value in the results list, including CancelledError and plain bugs, so the caller must inspect each item. When partial results are acceptable, the clearest choice is usually to stay with TaskGroup and have each child return an explicit result object, catching only the failures you can degrade around. A bug still raises, and the group still cancels the rest.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from dataclasses import dataclass

EXPECTED = (ConnectionError, TimeoutError)  # failures we can degrade around


@dataclass(frozen=True)
class Outcome:
    source: str
    value: object = None
    error: BaseException | None = None

    @property
    def ok(self) -> bool:
        return self.error is None


async def settle(source: str, fetch) -> Outcome:
    try:
        return Outcome(source, value=await fetch())
    except EXPECTED as exc:     # anything else is a bug: let the group see it
        return Outcome(source, error=exc)


async def dashboard(fetch_forecast, fetch_telemetry) -> list[Outcome]:
    async with asyncio.TaskGroup() as group:
        forecast = group.create_task(settle("forecast", fetch_forecast))
        telemetry = group.create_task(settle("telemetry", fetch_telemetry))
    return [forecast.result(), telemetry.result()]


async def dashboard_with_gather(fetch_forecast, fetch_telemetry):
    results = await asyncio.gather(fetch_forecast(), fetch_telemetry(),
                                   return_exceptions=True)
    # Every failure comes back as a value, including bugs and CancelledError,
    # so the caller must inspect each item.
    return [Outcome(source, error=result) if isinstance(result, BaseException)
            else Outcome(source, value=result)
            for source, result in zip(("forecast", "telemetry"), results)]`,
      explanation:
        "Executable. settle() turns expected failures, a refused connection or a timeout, into an Outcome with an error instead of raising, so the dashboard can show the forecast with the telemetry panel marked unavailable. Any other exception escapes settle() and fails the whole group. dashboard_with_gather() shows the gather alternative: every result has to be checked with isinstance(), because a bug and a CancelledError arrive in the list as values too.",
    },
    {
      type: "text",
      content:
        "6. Testing cancellation and cleanup deterministically. A useful test needs a sibling that is mid-work when the failure arrives. Arrange that with an asyncio.Event instead of sleeps: the telemetry fake sets opened once it is streaming, and the forecast fake waits for opened before raising. A sleep only makes the order likely; the Event makes it certain. Then assert three separate things, because each can break independently: the failure propagated (an ExceptionGroup containing ConnectionError), the sibling was cancelled (it saw CancelledError), and the cleanup finished (the connection's close completed, not merely started). Bound every test with asyncio.timeout so a bug that hangs fails in a second instead of blocking the suite.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest

from partial import dashboard, dashboard_with_gather
from posse import fetch_telemetry, run


def run_bounded(scenario, seconds: float = 1.0):
    """Run a scenario; a hang fails in one second instead of blocking."""
    async def bounded():
        async with asyncio.timeout(seconds):
            return await scenario()
    return asyncio.run(bounded())


class Connection:
    def __init__(self):
        self.close_started = self.closed = False

    async def close(self):
        self.close_started = True
        await asyncio.sleep(0)              # cleanup that itself awaits
        self.closed = True


class Stream:
    def __init__(self, opened: asyncio.Event):
        self.opened = opened

    async def read_all(self):
        self.opened.set()                   # tell the test we are streaming
        await asyncio.Event().wait()        # never finishes on its own


async def ok(value="forecast"):
    return value


def test_all_children_succeed():
    async def telemetry():
        return "readings"
    assert run_bounded(lambda: run(ok, telemetry)) == ("forecast", "readings")


def test_failure_cancels_sibling_and_cleanup_completes():
    connection, seen = Connection(), {}

    async def scenario():
        opened = asyncio.Event()

        async def forecast():
            await opened.wait()             # fail only once telemetry streams
            raise ConnectionError("forecast provider refused")

        async def telemetry():
            try:
                return await fetch_telemetry(Stream(opened), connection)
            except asyncio.CancelledError:
                seen["cancelled"] = True
                raise

        with pytest.raises(ExceptionGroup) as caught:
            await run(forecast, telemetry)
        return caught.value

    group = run_bounded(scenario)
    assert group.subgroup(ConnectionError) is not None     # 1. propagation
    assert seen == {"cancelled": True}                     # 2. cancellation
    assert connection.closed                               # 3. cleanup finished


def test_unowned_task_outlives_the_group():
    async def scenario():
        release = asyncio.Event()
        async with asyncio.TaskGroup() as group:
            stray = asyncio.create_task(release.wait())    # not group.create_task
            group.create_task(ok())
        outlived = not stray.done()         # the group exited without it
        release.set()
        await stray
        return outlived
    assert run_bounded(scenario)


@pytest.mark.parametrize("dashboard_fn", [dashboard, dashboard_with_gather])
def test_partial_success_reports_each_source(dashboard_fn):
    async def telemetry():
        raise ConnectionError("telemetry relay down")
    forecast, readings = run_bounded(lambda: dashboard_fn(ok, telemetry))
    assert forecast.ok and forecast.value == "forecast"
    assert not readings.ok and isinstance(readings.error, ConnectionError)


def test_unexpected_error_is_not_degraded():
    async def telemetry():
        raise ValueError("bad reading format")              # a bug, not an outage
    with pytest.raises(ExceptionGroup) as caught:
        run_bounded(lambda: dashboard(ok, telemetry))
    assert caught.value.subgroup(ValueError) is not None`,
      explanation:
        "The tests form a small matrix: every child succeeds; one fails while a sibling is mid-stream; a task outside the group outlives it; partial success through dashboard() and dashboard_with_gather(); and an unexpected error that is not degraded. In the failure test, the Event fixes the order: without it the test happens to pass today only because the event loop starts telemetry before it processes the failure, a scheduling detail nothing guarantees. Removing the finally block fails the cleanup assertion, and catching every exception in settle() fails the last test.",
    },
    {
      type: "text",
      content:
        "7. Cancellation edge cases. Five behaviours catch people out, and each has a deterministic test. Cancelling the code that owns the group cancels every child and re-raises CancelledError, not an ExceptionGroup, because nobody failed. A child cancelled before its first step never runs at all, so its finally block never runs either: a resource opened before create_task and handed to the child must be closed by whoever opened it, not by the child's finally. Cancellation stops future work but doesn't undo work already done: a write that completed before the cancel stays written, which is why retried writes must be idempotent. A task created with asyncio.create_task inside a child isn't owned by the group and keeps running after the group exits. And a child that catches CancelledError and keeps working holds the whole group open, then performs its side effects after the failure everyone else already saw.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest


async def child(name, log, started, release):
    try:
        started.set()
        await release.wait()
        log.append(f"{name}: finished")
    except asyncio.CancelledError:
        log.append(f"{name}: cancelled")
        raise
    finally:
        log.append(f"{name}: cleanup")


def test_external_cancellation_cancels_every_child():
    async def main():
        log, release = [], asyncio.Event()
        a_started, b_started = asyncio.Event(), asyncio.Event()

        async def run_group():
            async with asyncio.TaskGroup() as group:
                group.create_task(child("A", log, a_started, release))
                group.create_task(child("B", log, b_started, release))

        outer = asyncio.create_task(run_group())
        await a_started.wait()
        await b_started.wait()
        outer.cancel()  # cancelled from outside: nobody failed
        with pytest.raises(asyncio.CancelledError):  # not an ExceptionGroup
            await outer
        return log

    assert sorted(asyncio.run(main())) == [
        "A: cancelled",
        "A: cleanup",
        "B: cancelled",
        "B: cleanup",
    ]


def test_a_child_cancelled_before_its_first_step_never_runs():
    async def main():
        log = []

        async def never_started():
            try:
                log.append("telemetry: started")
                await asyncio.sleep(10)
            finally:
                log.append("telemetry: cleanup")

        with pytest.raises(ExceptionGroup) as info:
            async with asyncio.TaskGroup() as group:
                group.create_task(never_started())
                raise ConnectionError(
                    "config invalid"
                )  # fails before the child's first step
        assert info.group_contains(ConnectionError)
        return log

    assert (
        asyncio.run(main()) == []
    )  # no body ran, so no finally ran either


def test_cancellation_does_not_undo_side_effects():
    async def main():
        ledger, wrote = [], asyncio.Event()

        async def writer():
            ledger.append(
                "reading 42 stored"
            )  # the side effect has happened
            wrote.set()
            await asyncio.Event().wait()

        async def failer():
            await wrote.wait()
            raise ConnectionError("upstream gone")

        with pytest.raises(ExceptionGroup):
            async with asyncio.TaskGroup() as group:
                group.create_task(writer())
                group.create_task(failer())
        return ledger

    assert asyncio.run(main()) == [
        "reading 42 stored"
    ]  # cancelled, not rolled back


def test_a_task_the_group_does_not_own_outlives_it():
    async def main():
        stray_running, stop = asyncio.Event(), asyncio.Event()
        strays = []

        async def stray():
            stray_running.set()
            await stop.wait()

        async def spawner():
            strays.append(
                asyncio.create_task(stray())
            )  # not group.create_task
            await stray_running.wait()
            raise ConnectionError("spawner failed")

        with pytest.raises(ExceptionGroup):
            async with asyncio.TaskGroup() as group:
                group.create_task(spawner())
        alive = not strays[0].done()
        strays[0].cancel()
        await asyncio.gather(strays[0], return_exceptions=True)
        return alive

    assert asyncio.run(main()) is True


def test_swallowed_cancellation_holds_the_group_and_writes_late():
    async def main():
        log, cancelled_seen, finish = [], asyncio.Event(), asyncio.Event()

        async def stubborn():
            try:
                await asyncio.Event().wait()
            except asyncio.CancelledError:
                cancelled_seen.set()
                await (
                    finish.wait()
                )  # swallows the request and keeps working
                log.append("stubborn: wrote after cancel")

        async def failer():
            raise ConnectionError("API failed")

        async def release_later():
            await cancelled_seen.wait()
            log.append("group still waiting")
            finish.set()

        helper = asyncio.create_task(release_later())
        with pytest.raises(ExceptionGroup) as info:
            async with asyncio.TaskGroup() as group:
                group.create_task(stubborn())
                await asyncio.sleep(
                    0
                )  # let stubborn reach its await before the failure
                group.create_task(failer())
        await helper
        assert info.group_contains(ConnectionError)
        return log

    assert asyncio.run(main()) == [
        "group still waiting",
        "stubborn: wrote after cancel",
    ]`,
      explanation:
        "Every ordering comes from an asyncio.Event, never a sleep, so each test gives the same result on every run. The never-started test raises in the group body right after create_task, before the child gets its first step. The swallowed-cancellation test records that the group was still waiting when the stubborn child wrote, which is exactly the delay the quiz asks about.",
    },
    {
      type: "text",
      content:
        "8. Debrief. A TaskGroup owns the tasks created through it, cancels unfinished siblings when one fails, waits for their cleanup, and reports failures as an ExceptionGroup that except* can take apart. Cancellation is a request delivered at the next await, and cleanup must be written and tested to finish, not just to begin. Two earlier lessons connect here. Partial success is graceful degradation (Fail Closed or Degrade Gracefully?): decide which failures a caller can work around and label what is missing. And because the group does not roll back a cancelled sibling's completed work, any write that might be retried should be idempotent (Duplicate Writes: The Phantom POST).",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Give every task an owner. A group that waits for its children, cancels them together and reports their failures turns stray background work into something you can reason about and test.",
    },
  ],
  simulationId: "sim-taskgroup",
  quizId: "quiz-taskgroup",
  tags: ["asyncio", "structured-concurrency", "cancellation"],
  published: true,
});
