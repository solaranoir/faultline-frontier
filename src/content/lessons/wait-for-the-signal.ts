import { LessonSchema } from "../../schemas/lesson";

/** Wait for the Signal (issue 334): asyncio.Condition with identity-based replica health, explicit test synchronization, cancellation and bounded waits. */
export const waitForTheSignalLesson = LessonSchema.parse({
  id: "lesson-wait-for-the-signal",
  slug: "wait-for-the-signal",
  title: "Wait for the Signal: Coordinating Tasks with asyncio.Condition",
  summary:
    "A Condition pairs a lock around shared state with a way to sleep until that state satisfies a predicate. Track replica health by identity, wait with a bound, survive cancellation, and test waiters without a single sleep(0), using a second condition on the same lock.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-wait-for-the-signal",
  estimatedMinutes: 30,
  learningObjectives: [
    "Describe how wait() releases the lock, sleeps, and reacquires it before returning, and why wait_for re-checks its predicate.",
    "Track state by identity so repeated reports can't satisfy a predicate.",
    "Bound a wait with asyncio.timeout and keep shared counters correct through timeouts and cancellation.",
    "Test waiting tasks with explicit synchronization instead of repeated asyncio.sleep(0).",
  ],
  prerequisites: [
    "Hold Your Horses: Concurrency Limits",
    "No Taking It Back: Cancellation, Commit, and Rollback",
    "Copies Have Obligations: Quorum Reads and Writes",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The replicated store must not take writes until a quorum of replicas reports healthy. Several tasks wait for that moment; health reports arrive whenever they arrive. An Event can say 'something happened', but these waiters need 'the state is now such-and-such', checked under the same lock that protects the state. That is a condition variable.",
    },
    {
      type: "text",
      content:
        "1. What a Condition does. asyncio.Condition wraps a lock. A waiter acquires it, checks a predicate on the shared state and, if the predicate is false, calls wait(): that releases the lock and sleeps until another task calls notify() or notify_all() while holding the lock. On waking, wait() reacquires the lock before it returns. A wakeup means only 'the state may have changed': by the time the waiter holds the lock again, the state may have changed back, another waiter may have acted first, or the notifier may have changed something irrelevant. So the predicate must be checked again, every time. wait_for(predicate) is that loop: check, wait, check again.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio


class CountingReplicaSet:
    """The original: counts reports, not replicas."""

    def __init__(self) -> None:
        self.condition = asyncio.Condition()
        self.healthy = 0

    async def mark_healthy(self, name: str) -> None:
        async with self.condition:
            self.healthy += 1
            self.condition.notify_all()

    async def wait_for_quorum(self, needed: int) -> int:
        async with self.condition:
            await self.condition.wait_for(lambda: self.healthy >= needed)
            return self.healthy`,
      explanation:
        "The original replica-health example, with a name added to each report. It counts reports, not replicas.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio


class ReplicaSet:
    def __init__(self) -> None:
        lock = asyncio.Lock()
        self.changed = asyncio.Condition(lock)    # health changed: wakes quorum waiters
        self.checked = asyncio.Condition(lock)    # a waiter checked its predicate: wakes tests
        self.healthy: set[str] = set()            # identity: which replicas, not how many reports
        self.checks = 0
        self.waiting = 0

    async def mark_healthy(self, name: str) -> None:
        async with self.changed:
            self.healthy.add(name)
            self.changed.notify_all()

    async def mark_unhealthy(self, name: str) -> None:
        async with self.changed:
            self.healthy.discard(name)
            self.changed.notify_all()

    async def wait_for_quorum(self, needed: int, timeout: float) -> frozenset[str]:
        def ready() -> bool:                      # runs with the lock held
            self.checks += 1
            self.checked.notify_all()
            return len(self.healthy) >= needed

        async with asyncio.timeout(timeout):
            async with self.changed:
                self.waiting += 1
                try:
                    await self.changed.wait_for(ready)
                finally:
                    self.waiting -= 1             # the lock is held again here, even on cancel
                return frozenset(self.healthy)    # a snapshot, not a reservation

    async def until_checks(self, count: int, timeout: float = 1.0) -> None:
        """For tests: return once waiters have checked their predicates \`count\` times in all.

        A waiter checks with the lock held and releases it only by waiting (or returning),
        so when this returns, every waiter that checked is back in wait() or done.
        """
        async with asyncio.timeout(timeout):          # a broken waiter fails the test, not hangs it
            async with self.checked:
                await self.checked.wait_for(lambda: self.checks >= count)`,
      explanation:
        "Identity-based state: a set of names. Two conditions share one lock: changed wakes quorum waiters, and checked lets a test follow the waiters. Each predicate check runs with the lock held, counts itself and notifies checked, which wakes observers and not the other waiters. The result is a frozenset snapshot.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

from health import ReplicaSet
from health_naive import CountingReplicaSet


def test_counting_reports_lets_one_replica_look_like_a_quorum():
    async def scenario():
        replicas = CountingReplicaSet()
        await replicas.mark_healthy("r1")
        await replicas.mark_healthy("r1")          # the same replica reports twice
        return await replicas.wait_for_quorum(2)

    assert asyncio.run(scenario()) == 2            # "quorum" of one replica


def test_a_set_of_names_counts_each_replica_once():
    async def scenario():
        replicas = ReplicaSet()
        await replicas.mark_healthy("r1")
        await replicas.mark_healthy("r1")
        waiter = asyncio.create_task(replicas.wait_for_quorum(2, timeout=1.0))
        await replicas.until_checks(1)      # checked once: 1 < 2, now waiting
        assert not waiter.done()
        await replicas.mark_healthy("r2")
        return await waiter

    assert asyncio.run(scenario()) == {"r1", "r2"}`,
      explanation:
        "The same replica reporting twice satisfies the counting version's quorum of two. The set version waits for a second, different replica.",
    },
    {
      type: "text",
      content:
        "2. Synchronize tests on facts, not on scheduling. The original test called asyncio.sleep(0) five times and assumed the waiters had run by then. That depends on how many steps the event loop needs, which changes with the code. Wait instead for something the code makes true. until_checks(n) waits on the checked condition until waiters have checked their predicates n times in all. Because a waiter checks with the lock held and releases it only by waiting or returning, once until_checks returns, every waiter that has checked is back in wait() or finished. The same technique answers the brief's hardest test: a notification that doesn't satisfy the predicate must leave waiters waiting, and the test can prove each of them re-checked.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Why a second condition? If waiters announced themselves with notify_all() on the condition they wait on, each announcement would wake the other waiters, and a test could see a woken waiter that hadn't re-checked yet. Two conditions on one lock keep observers and waiters apart.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest

from health import ReplicaSet


def test_an_initially_satisfied_predicate_does_not_wait():
    async def scenario():
        replicas = ReplicaSet()
        for name in ("r1", "r2"):
            await replicas.mark_healthy(name)
        return await replicas.wait_for_quorum(2, timeout=0.0)   # no notification needed

    assert asyncio.run(scenario()) == {"r1", "r2"}


def test_a_notification_that_does_not_satisfy_the_predicate_keeps_waiters_waiting():
    async def scenario():
        replicas = ReplicaSet()
        waiters = [asyncio.create_task(replicas.wait_for_quorum(2, timeout=1.0)) for _ in range(3)]
        await replicas.until_checks(3)                    # each checked once, and is waiting
        await replicas.mark_healthy("r1")                 # notified, but 1 < 2
        await replicas.until_checks(6)                    # each woke, re-checked, waits again
        await replicas.mark_unhealthy("r9")               # notified; nothing changed at all
        await replicas.until_checks(9)
        assert not any(waiter.done() for waiter in waiters)
        await replicas.mark_healthy("r2")
        return await asyncio.gather(*waiters)

    assert asyncio.run(scenario()) == [{"r1", "r2"}] * 3   # every eligible waiter proceeds


def test_cancelling_a_waiter_leaves_the_set_consistent():
    async def scenario():
        replicas = ReplicaSet()
        waiter = asyncio.create_task(replicas.wait_for_quorum(2, timeout=1.0))
        await replicas.until_checks(1)
        waiter.cancel()
        with pytest.raises(asyncio.CancelledError):
            await waiter
        assert replicas.waiting == 0
        assert not replicas.changed.locked()              # the lock was released on the way out

    asyncio.run(scenario())


def test_bounded_waiting_raises_timeout_error():
    async def scenario():
        replicas = ReplicaSet()
        await replicas.mark_healthy("r1")
        with pytest.raises(TimeoutError):
            await replicas.wait_for_quorum(2, timeout=0.05)
        assert replicas.waiting == 0

    asyncio.run(scenario())


def test_a_satisfied_predicate_reserves_nothing():
    async def scenario():
        replicas = ReplicaSet()
        for name in ("r1", "r2"):
            await replicas.mark_healthy(name)
        quorum = await replicas.wait_for_quorum(2, timeout=1.0)
        await replicas.mark_unhealthy("r2")               # health changes after we return
        return quorum, replicas.healthy

    quorum, now = asyncio.run(scenario())
    assert quorum == {"r1", "r2"} and now == {"r1"}       # the caller must still handle failure`,
      explanation:
        "An already-true predicate returns at once, with timeout 0. Notifications for r1, then for an unknown r9, wake all three waiters, and the test waits for nine checks before asserting none finished. Cancellation leaves the count right and the lock free. asyncio.timeout bounds the wait. And the last test is the warning below, as code.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "A satisfied predicate reserves nothing. wait_for_quorum returns a snapshot; the moment it returns, a replica can fail. Callers still handle write failures, and the quorum check is advice for when to start, not a promise about what follows.",
    },
    {
      type: "text",
      content:
        "3. Cancellation and bounded waits. Condition.wait reacquires the lock even when the waiting task is cancelled, so cleanup in a finally block runs with the lock held, and shared counters stay consistent. Wrap the whole wait in asyncio.timeout(seconds): on expiry the task is cancelled inside wait(), the lock is reacquired and released, and TimeoutError reaches the caller. notify() wakes one waiter and notify_all() wakes all; with waiters on different predicates, notify() can wake one whose predicate is still false while another stays asleep, so use notify_all() unless every waiter is interchangeable.",
    },
    {
      type: "text",
      content:
        "20-MINUTE LAB: Wait for the Signal, a graded challenge in the Proving Grounds. Build a HealthBoard with identity-based health, quorum and named-replica waits, timeouts and cancellation, and the checked condition that the grader uses to follow your waiters: the hidden tests never sleep to let tasks run.",
    },
    {
      type: "text",
      content:
        "4. Debrief. A Condition is a lock plus a way to sleep until a predicate on locked state holds; a wakeup is a hint, and the predicate decides. Track who reported, not how many reports arrived. Bound every wait, rely on the reacquired lock in finally blocks, and prefer notify_all when waiters differ. In tests, wait for facts the code makes true; sleep(0) loops test the scheduler, not the code. The next lesson asks what a registry of connections should own.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Why must code that uses a condition variable re-check its predicate after waking? Because a wakeup only says the state may have changed. Between the notify and the moment the waiter reacquires the lock, another task can change the state back or consume what it was waiting for, the notifier may have changed something unrelated, and some platforms allow spurious wakeups. wait_for(predicate) loops: check, wait, check again. Follow-up: how would you test that a waiter keeps waiting after an irrelevant notification? Make the waiter's checks observable (a counter updated under the lock and a second condition to wait on) and assert after it has provably re-checked, instead of yielding with sleep(0) and hoping.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Wake on change, proceed on truth. A notification is a reason to look; only the predicate, checked under the lock, is a reason to act.",
    },
  ],
  simulationId: "sim-wait-for-the-signal",
  quizId: "quiz-wait-for-the-signal",
  tags: ["asyncio", "condition-variables", "synchronization", "cancellation", "python"],
  published: true,
  version: 1,
});
