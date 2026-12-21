import { LessonSchema } from "../../schemas/lesson";

/**
 * The cumulative capstone (issue 287): it keeps the original lesson's id and
 * slug, so earlier progress stays attached, and builds on the six lessons
 * that took over its individual topics.
 */
export const failureRecoveryLesson = LessonSchema.parse({
  id: "lesson-failure-recovery-01",
  slug: "distributed-systems-failure-recovery-01",
  title: "When Everything Works Until It Doesn't",
  summary:
    "Capstone: build the recovery coordinator that decides whether the fort is ready for traffic, combining protocols, bounded retries and TaskGroup, and know what a green report does and doesn't prove.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 40,
  codingChallengeId: "challenge-recovery-coordinator",
  learningObjectives: [
    "Compose a protocol, bounded retries and a TaskGroup into one recovery coordinator",
    "Place retries inside each concurrent task, and explain why not around the whole round",
    "Trace how transient failures, unhealthy answers, bugs and cancellation travel through the coordinator",
    "Bound the coordinator's worst-case time, and add an overall deadline",
    "Test the coordinator deterministically, and distinguish availability from shared-state and message-processing correctness",
  ],
  prerequisites: [
    "The Missing Supply Crate",
    "The Silent Relay",
    "The Shipment That Arrived Twice",
    "The Fractured Watch",
    "A Badge Without a Bloodline",
    "Yesterday's Weather Report",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: After every deploy, Fort Ledger's recovery coordinator decides whether the fort may take traffic again. It must ask three dependencies, the API gateway, the observation database and the message broker, whether they are healthy, and answer within a few seconds. Over the last six lessons you met each of its problems on its own: a relay that drops calls (The Silent Relay), a round that must run concurrently and stop cleanly on a bug (The Fractured Watch), dependencies of different makes (A Badge Without a Bloodline), and a cache that froze an answer (Yesterday's Weather Report). This capstone is about how those pieces interact. It doesn't reteach them; if a term is unfamiliar, revisit the lesson that introduced it.",
    },
    {
      type: "text",
      content:
        "1. What the coordinator is made of. Three layers, each from an earlier lesson. The HealthChecker protocol says what a dependency must offer: async check_health() returning True or False. check_with_retry(service) asks one dependency, retrying only ConnectionError and TimeoutError with capped exponential backoff, and returns False when its attempts run out. check_all(services) runs check_with_retry for every dependency at once inside an asyncio.TaskGroup and returns a dict of answers. Those two functions are what the Proving Grounds asks you to build; the decisions below are about how they fit together.",
    },
    {
      type: "text",
      content:
        "2. Where the retries go. Put the retry inside each task, around one dependency, not around the whole round. With retries inside, a broker that drops two calls retries on its own while the API and database answers are already in; the round takes as long as the slowest dependency's retries. With a retry wrapped around check_all, one flapping broker would re-check the healthy dependencies too, multiplying load on services that were fine, and because expected failures are converted to False inside each task, there would be nothing for the outer retry to see anyway. The same reasoning places the conversion of exhaustion to False inside check_with_retry: a dependency that never answered is a definite 'unhealthy', not an exception for the group.",
    },
    {
      type: "text",
      content:
        "3. How each kind of failure travels. A transient failure (ConnectionError, TimeoutError) is caught by check_with_retry and retried; if attempts run out it becomes False, and the round continues. An unhealthy answer (check_health() returns False) is returned as it is, without retrying. A bug, say a KeyError in a checker, is not in the retryable list, so it passes straight through check_with_retry, escapes its task, and the TaskGroup cancels every sibling and raises an ExceptionGroup. Cancellation of the whole coordinator, for example during shutdown, arrives as CancelledError at whatever each task is awaiting, including a backoff sleep, and because CancelledError is a BaseException, the retry loop's except clause never catches it.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "A sibling that is waiting out a backoff delay is still cancelled when another task fails: asyncio.sleep is an await point, so CancelledError is delivered right there. That is why the retry loop must never catch BaseException, and why its sleep must be an awaitable, not time.sleep, which would block the whole event loop.",
    },
    {
      type: "text",
      content:
        "4. Bounding the time. Every layer adds time, so add it up before production does. With max_attempts=3, base 0.1 s and cap 1 s, one dependency waits at most 0.1 + 0.2 = 0.3 s between attempts, plus three calls of up to its own call timeout. Because the dependencies run concurrently, the round's worst case is the slowest dependency's worst case, not the sum. A deploy pipeline usually also wants an overall deadline, a promise that the coordinator answers within, say, five seconds whatever the checks do. asyncio.timeout() provides one: when it expires, it cancels the work inside it, which cancels the TaskGroup and every task in it, and raises TimeoutError to the caller.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

from coordinator import check_all   # the Proving Grounds' coordinator


async def ready_for_traffic(services: dict, budget: float = 5.0) -> bool:
    """True only if every dependency is healthy within budget seconds."""
    try:
        async with asyncio.timeout(budget):  # Python 3.11+
            report = await check_all(services)
    except TimeoutError:
        return False                        # no complete answer in time
    return all(report.values())`,
      explanation:
        "Executable on Python 3.11+, given a check_all like the one you build in the Proving Grounds. The deadline wraps the whole round, so one slow dependency can't hold the deploy forever. TimeoutError here can only mean the deadline expired, because check_with_retry already turned each check's own timeouts into False. A bug still surfaces as an ExceptionGroup, which this function deliberately doesn't catch.",
    },
    {
      type: "text",
      content:
        "5. Why the coordinator never caches. It is tempting to put @lru_cache on check_health or on ready_for_traffic so repeated deploy steps are fast. Yesterday's Weather Report showed why not: the cache has no expiry, so the coordinator would keep reporting the state of the first call, and on an async function it would cache a coroutine that fails the second time it is awaited. Readiness is an observation of the world at this moment; the whole point is to ask again.",
    },
    {
      type: "text",
      content:
        "6. Testing the coordinator. Each layer has its own failure to reproduce, and a test double for each dependency (any class with async check_health(), no inheritance needed) lets the test choose it. Inject sleep so backoff delays are recorded, not waited. Script each fake: healthy; transient twice then healthy; always timing out; unhealthy; raising a bug. Use events, never sleeps, to prove the checks run concurrently and to hold a sibling inside its backoff while another task fails. Bound every test with asyncio.timeout so a broken coordinator fails instead of hanging. The assertions: the report's values, each fake's call count, the recorded delays, which fakes were cancelled, and the ExceptionGroup's contents.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest

from coordinator import check_all


class Scripted:
    """A HealthChecker double: replays outcomes, remembers what happened."""

    def __init__(self, *outcomes):
        self.outcomes, self.calls, self.cancelled = list(outcomes), 0, False

    async def check_health(self) -> bool:
        self.calls += 1
        outcome = self.outcomes.pop(0) if len(self.outcomes) > 1 else self.outcomes[0]
        if isinstance(outcome, BaseException):
            raise outcome
        return outcome


def test_one_round_with_every_kind_of_answer():
    delays = []

    async def fake_sleep(seconds):
        delays.append(seconds)

    services = {
        "api": Scripted(True),
        "database": Scripted(ConnectionError(), ConnectionError(), True),  # recovers
        "broker": Scripted(TimeoutError()),                                # never answers
        "cache": Scripted(False),                                          # unhealthy
    }

    async def round_():
        async with asyncio.timeout(1):
            return await check_all(services, sleep=fake_sleep)

    report = asyncio.run(round_())
    assert report == {"api": True, "database": True, "broker": False, "cache": False}
    assert [s.calls for s in services.values()] == [1, 3, 3, 1]
    assert sorted(delays) == pytest.approx([0.1, 0.1, 0.2, 0.2])`,
      explanation:
        "Executable with pytest, given the Proving Grounds' coordinator saved as coordinator.py, with its default settings (three attempts, base 0.1 s). One round covers four answers at once. The database and broker each record waits of 0.1 and 0.2 seconds; they run concurrently, so the delays are compared sorted. The Proving Grounds tests add the bug and cancellation cases.",
    },
    {
      type: "text",
      content:
        "7. Debrief: what a green report proves. A coordinator that reports every dependency healthy has established dependency availability: each service answered, within the retry and time budget, at that moment. It says nothing about two other kinds of correctness from this sequence. Shared-state correctness, from The Missing Supply Crate, is whether concurrent requests preserve invariants such as stock = start - successful purchases; a healthy database can still lose updates if the code reads, decides and writes. Message-processing correctness, from The Shipment That Arrived Twice, is whether redelivered messages are applied once; a healthy broker will still redeliver after a crash. Readiness checks, atomic updates and idempotent handlers protect different things, and a reliable system needs all three, each verified by its own tests.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "PRINCIPLE: Recover in layers, and know what each layer proves. Retries absorb blips, the task group bounds the round and surfaces bugs, cancellation always gets through, and a green report means 'available', not 'correct'.",
    },
  ],
  simulationId: "sim-failure-recovery-01",
  quizId: "quiz-failure-recovery-01",
  tags: ["recovery", "health-checks", "retries", "taskgroup", "protocol", "cancellation", "pytest"],
  published: true,
  version: 2,
});
