import { LessonSchema } from "../../schemas/lesson";

export const fracturedWatchLesson = LessonSchema.parse({
  id: "lesson-fractured-watch",
  slug: "fractured-watch",
  title: "The Fractured Watch",
  summary:
    "Check every dependency at once, report a down dependency as unhealthy, and let a real bug stop the whole round cleanly. TaskGroup, ExceptionGroup and cancellation, applied to health checks.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-fractured-watch",
  estimatedMinutes: 30,
  learningObjectives: [
    "Compare sequential and concurrent execution of independent async checks",
    "Describe a task's lifecycle and why every task needs an owner",
    "Turn expected operational failures into results inside each task, and let unexpected exceptions propagate",
    "Handle the ExceptionGroup a TaskGroup raises, and keep cancellation flowing",
    "Verify concurrency and cancellation with events instead of sleeps",
  ],
  prerequisites: ["TaskGroup: The Posse Stays Together", "async/await fundamentals", "Basic pytest usage"],
  content: [
    {
      type: "text",
      content:
        "Every minute, the night watch at Fort Ledger asks three lookouts for a report: the API gateway, the database and the message broker. Each lookout takes up to two seconds to answer. The watch officer asks them one after another, so a round takes six seconds, and when the broker's lookout hangs, the whole report waits for it. Worse, when a lookout's own code has a bug, the round fails halfway and the officer has no idea what the other two would have said. What the fort expects: a report within about two seconds, a down dependency shown as down, and a buggy lookout stopping the round cleanly instead of leaving work half done.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import time


async def lookout(name: str, seconds: float) -> bool:
    await asyncio.sleep(seconds)             # stands in for a network call
    return True


async def round_sequential() -> dict[str, bool]:
    report = {}
    for name in ("api", "database", "broker"):
        report[name] = await lookout(name, 0.2)   # each waits for the last
    return report


if __name__ == "__main__":
    start = time.monotonic()
    asyncio.run(round_sequential())
    print(f"{time.monotonic() - start:.1f} s")    # about 0.6 s: the sum`,
      explanation:
        "Executable. Each await finishes before the next check starts, so the round takes the sum of the checks: 0.6 s here, six seconds with the fort's real two-second lookouts. The checks don't depend on each other, so nothing requires them to wait.",
    },
    {
      type: "text",
      content:
        "1. Tasks and their lifecycle. Awaiting a coroutine runs it to completion before the next line. To run independent checks concurrently, each needs to be a task: an object the event loop schedules and runs alongside other tasks, interleaving them at each await. A task is created pending, runs until it finishes with a result or an exception, or is cancelled. asyncio.create_task() starts one, but leaves you responsible for it: if you lose track of a task, its exception goes unreported and it can outlive the code that started it. Structured concurrency, which TaskGroup: The Posse Stays Together introduced, gives every task an owner instead. An async with asyncio.TaskGroup() block starts tasks with group.create_task(), waits for all of them before the block ends, and if one raises an unexpected exception, cancels the others and raises an ExceptionGroup. An ExceptionGroup is one exception that carries a list of exceptions, because concurrent work can fail in several ways at once.",
    },
    {
      type: "text",
      content:
        "2. Expected and unexpected failures. A health check can go wrong in two very different ways. An expected operational failure is the thing being checked for: the broker refuses the connection or times out. That's not a bug in the watch; it's the answer, and the report should say 'broker: unhealthy'. An unexpected exception is a defect, such as a KeyError in the lookout's own code. The report can't be trusted then, and the right response is to stop the round and surface the error. TaskGroup treats every exception that escapes a task as unexpected: it cancels the siblings and raises. So the design rule is to catch expected failures inside each task, where they become ordinary results, and let only the unexpected ones escape. If a refused connection escaped, the group would cancel the healthy checks and the report would lose their answers.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from collections.abc import Awaitable, Callable

UNREACHABLE = (ConnectionError, TimeoutError)   # expected: the answer is "no reading"


async def read_sensor(read: Callable[[], Awaitable[float]]) -> float | None:
    try:
        return await read()
    except UNREACHABLE:
        return None                          # a result, not an escape


async def gather_readings(sensors: dict[str, Callable[[], Awaitable[float]]]) -> dict[str, float | None]:
    """Read every sensor at once. An unreachable sensor reads None.

    Any other exception cancels the remaining reads and propagates as an
    ExceptionGroup, because a broken sensor driver makes the batch untrustworthy.
    """
    async with asyncio.TaskGroup() as group:
        tasks = {name: group.create_task(read_sensor(read)) for name, read in sensors.items()}
    return {name: task.result() for name, task in tasks.items()}`,
      explanation:
        "Executable on Python 3.11+. A worked example from a different scenario, weather-station sensors: each task converts the expected failures into None, so only defects reach the TaskGroup. By the time the async with block ends, every task has finished, so task.result() is safe to call. The round takes as long as the slowest sensor, not the sum.",
    },
    {
      type: "text",
      content:
        "3. Handling the ExceptionGroup and keeping cancellation flowing. The caller of a TaskGroup receives an ExceptionGroup, not the bare exception, even when only one task failed. except* matches exceptions inside a group by type, so the caller can log each defect and re-raise or degrade as it chooses. Cancellation needs one more rule. When the watch itself is cancelled, for example because the service is shutting down, asyncio delivers asyncio.CancelledError into the task; the TaskGroup cancels every child and re-raises it. CancelledError deliberately inherits from BaseException, not Exception, so except Exception lets it pass. Catching BaseException, or using a bare except, inside a check would swallow it: the check would carry on and return a result to a caller that has already gone.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import logging

from sensors import gather_readings

log = logging.getLogger("watch")


async def safe_report(sensors):
    try:
        return await gather_readings(sensors)
    except* KeyError as group:               # a defect in a sensor driver
        for error in group.exceptions:
            log.error("sensor driver bug: %r", error)
        raise                                # don't report half a batch as whole`,
      explanation:
        "Executable on Python 3.11+. except* runs once with a group of the matching exceptions; other exception types continue to propagate. Re-raising keeps the defect visible instead of turning it into a misleading partial report.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Never catch CancelledError to keep going. If a check needs cleanup, such as closing a connection, put it in a finally block, which runs on cancellation too, or catch CancelledError, clean up and re-raise. A check that swallows cancellation keeps the whole group, and its caller, waiting.",
    },
    {
      type: "text",
      content:
        "4. Testing concurrency and cancellation deterministically. Sleep-based tests guess at timing; events make it explicit. What failure is reproduced? A sequential round, a sibling left running after a bug, a swallowed cancellation. How is it controlled? Each fake check marks itself started and waits on an asyncio.Event, so the test decides exactly when checks finish. Concurrency is proved when every check has started before any is allowed to finish, which a sequential round can never do. Cancellation is proved when a sibling blocked on an event that is never set records CancelledError in a finally block. What behaviour is verified? The report's contents, which checks started, which were cancelled. Which assertions establish it? The started and cancelled sets, and pytest.raises(ExceptionGroup). What could mislead? A test with no time bound hangs instead of failing on a broken implementation, so wrap each run in asyncio.timeout(); and fast fake checks that finish immediately can pass a sequential implementation.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest

from sensors import gather_readings


class Gate:
    """Fake reads that report when they start and wait to be released."""

    def __init__(self, names):
        self.names, self.started, self.cancelled = set(names), set(), set()
        self.all_started, self.release = asyncio.Event(), asyncio.Event()

    def read(self, name, value=1.0, error=None):
        async def run():
            self.started.add(name)
            if self.started == self.names:
                self.all_started.set()
            try:
                await self.release.wait()
                if error:
                    raise error
                return value
            except asyncio.CancelledError:
                self.cancelled.add(name)
                raise
        return run


def test_reads_run_concurrently():
    async def scenario():
        gate = Gate(["a", "b", "c"])
        sensors = {n: gate.read(n) for n in "abc"}
        async with asyncio.timeout(1):
            batch = asyncio.create_task(gather_readings(sensors))
            await gate.all_started.wait()    # all three started before any finished
            gate.release.set()
            return await batch

    assert asyncio.run(scenario()) == {"a": 1.0, "b": 1.0, "c": 1.0}


def test_a_driver_bug_cancels_the_other_reads():
    async def scenario():
        gate = Gate(["ok"])                  # the healthy read reports through the gate

        async def buggy():
            await gate.all_started.wait()
            raise KeyError("calibration")

        sensors = {"ok": gate.read("ok"), "bug": buggy}
        async with asyncio.timeout(1):
            with pytest.raises(ExceptionGroup) as caught:
                await gather_readings(sensors)
        return gate, caught.value

    gate, group = asyncio.run(scenario())
    assert group.subgroup(KeyError) is not None
    assert gate.cancelled == {"ok"}          # never released, so it was cancelled`,
      explanation:
        "Executable with pytest on Python 3.11+. Nothing sleeps: the Gate's events decide when reads start and finish, and asyncio.timeout(1) turns a hang into a failure. The second test's healthy read waits on an event nobody sets, so the only way it can end is by being cancelled.",
    },
    {
      type: "text",
      content:
        "5. Debrief. Independent checks belong in concurrent tasks, and every task belongs to a TaskGroup that waits for it and cleans up after it. Decide which failures are answers and convert them to results inside each task; let defects escape so the group cancels the rest and raises an ExceptionGroup, which callers handle with except*. Never swallow cancellation. Test with events and time bounds, so the test controls the schedule instead of hoping for it. The capstone, When Everything Works Until It Doesn't, combines this round with The Silent Relay's retries.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "PRINCIPLE: A down dependency is an answer; a bug is an emergency. Turn the first into a result inside its task, and let the second cancel the round.",
    },
  ],
  simulationId: "sim-fractured-watch",
  quizId: "quiz-fractured-watch",
  tags: ["asyncio", "taskgroup", "exception-groups", "cancellation", "health-checks", "pytest"],
  published: true,
  version: 1,
});
