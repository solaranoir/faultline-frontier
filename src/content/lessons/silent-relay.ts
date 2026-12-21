import { LessonSchema } from "../../schemas/lesson";

export const silentRelayLesson = LessonSchema.parse({
  id: "lesson-silent-relay",
  slug: "silent-relay",
  title: "The Silent Relay",
  summary:
    "A relay drops two calls and answers the third. Decide which failures deserve another try, space the tries with capped exponential backoff and jitter, and test it all without waiting for a real clock.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-silent-relay",
  estimatedMinutes: 30,
  learningObjectives: [
    "Classify failures as transient or non-transient, and retry only the transient ones",
    "State exactly what a maximum attempt count includes",
    "Compute capped exponential backoff delays, with and without jitter",
    "Define what a retry function returns or raises when its attempts run out",
    "Test retry behavior deterministically by injecting sleep and randomness",
  ],
  prerequisites: ["async/await fundamentals", "Basic pytest usage"],
  content: [
    {
      type: "text",
      content:
        "The telegraph relay at Dry Gulch carries every message between the fort and the eastern line, and a watchdog checks it every minute. One morning the relay is restarting a circuit: the watchdog's first call is refused, the second times out, and the third gets a healthy answer. The expected behaviour is that the watchdog reports the relay healthy, perhaps a second late. The actual behaviour: the watchdog tried once, saw a refused connection, declared the relay dead and paged the night marshal, who restarted a relay that was already recovering. A single failed call is not the same as a failed service.",
    },
    {
      type: "code",
      language: "python",
      code: `async def relay_is_up(ping) -> bool:
    # One try. A refused connection during a restart is reported as "down".
    try:
        return await ping()
    except ConnectionError:
        return False`,
      explanation:
        "Illustrative. ping is an async function that returns True when the relay answers healthy. Treating one transport failure as a verdict turns every brief network blip into an outage report.",
    },
    {
      type: "text",
      content:
        "1. Transient and non-transient failures. A transient failure is one that may well succeed if you try again soon: a refused or reset connection, a timeout, an HTTP 503 (the service is temporarily unable to respond). A non-transient failure will fail again the same way: an HTTP 404, a validation error, a bug in your own code such as a TypeError. Retrying a non-transient failure wastes time and hides the real problem. Retry eligibility is the decision about which failures to retry, and it should be an explicit list, such as RETRYABLE = (ConnectionError, TimeoutError), rather than a bare except. There is a third outcome to keep apart from both: a definite answer. If the relay responds and says it is unhealthy, the call succeeded and delivered bad news. That answer is not a transport failure; whether to ask again is a separate policy decision, not a reason to retry automatically.",
    },
    {
      type: "text",
      content:
        "2. What 'maximum attempts' means. Retry code is full of off-by-one errors, so define the count precisely. In this lesson max_attempts is the total number of calls, including the first: max_attempts=3 means one call plus at most two retries, so at most two waits in between. There is never a wait after the final attempt, because nothing follows it. The simplest policy waits a fixed delay between attempts.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

RETRYABLE = (ConnectionError, TimeoutError)


async def relay_is_up_fixed(ping, max_attempts: int = 3, delay: float = 0.5) -> bool:
    for attempt in range(max_attempts):
        try:
            return await ping()
        except RETRYABLE:
            if attempt == max_attempts - 1:
                return False                 # out of attempts
            await asyncio.sleep(delay)       # the same wait every time
    return False`,
      explanation:
        "Executable. It now survives the restart, but every caller retries on the same fixed rhythm. That is fine for one watchdog and harmful for a thousand of them.",
    },
    {
      type: "text",
      content:
        "3. Bounded exponential backoff and jitter. Fixed delays have two problems. If the relay is overloaded, a steady stream of quick retries adds load at the moment it can least afford it. And when the relay fails, every client fails at the same moment, so with the same fixed delay they all retry at the same moment too: a synchronized retry storm. Exponential backoff makes each wait longer than the last, typically base * 2**n before retry n (counting from 0), so a struggling service gets more room the longer it struggles. Bounded means capped: min(cap, base * 2**n), so a long outage doesn't produce hour-long waits. Jitter adds randomness to each delay so clients spread out instead of retrying in step. With full jitter, the delay is a random value between 0 and the capped ceiling: random() * min(cap, base * 2**n).",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import random
from collections.abc import Awaitable, Callable

RETRYABLE = (ConnectionError, TimeoutError)


def backoff_delay(retry: int, base: float, cap: float, rand: Callable[[], float]) -> float:
    """Full jitter: rand() * min(cap, base * 2**retry), retry counted from 0."""
    growth = 2.0 ** min(retry, 1000)         # a float; 2**100000 as an int would overflow
    return rand() * min(cap, base * growth)


async def fetch_with_retry(
    fetch: Callable[[], Awaitable[str]],
    *,
    max_attempts: int = 4,
    base: float = 0.2,
    cap: float = 5.0,
    sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    rand: Callable[[], float] = random.random,
) -> str:
    """Return fetch()'s result, retrying transient failures.

    When attempts run out, re-raise the last transient error.
    Any other exception is a bug or a definite failure: raise it at once.
    """
    for attempt in range(max_attempts):
        try:
            return await fetch()
        except RETRYABLE:
            if attempt == max_attempts - 1:
                raise                         # exhausted: the caller decides
            await sleep(backoff_delay(attempt, base, cap, rand))
    raise AssertionError("unreachable when max_attempts >= 1")`,
      explanation:
        "Executable on Python 3.9+. A worked example for fetching a value: on exhaustion it re-raises the last error so the caller sees why. sleep and rand are parameters so a test can control time and randomness; production uses the defaults. Limiting the exponent matters during a very long outage: base * 2**5000 can't be converted to a float and raises OverflowError, while the capped version simply returns the cap.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Retry only what is safe to repeat. Asking a relay whether it is healthy changes nothing, so it can be retried freely. A request that charges a card or ships a crate can commit and then time out; retrying it needs the idempotency keys from Duplicate Writes: The Phantom POST. And never catch BaseException: asyncio.CancelledError is a BaseException so that retry loops like these let cancellation through.",
    },
    {
      type: "text",
      content:
        "4. Exhaustion: decide what the caller gets. When the last attempt fails, the function must do something definite, and the contract should say what. Re-raising the last error, as fetch_with_retry does, suits callers that need a value: they can't continue without one, and the error explains why. Returning a value suits a yes-or-no question: a health check that runs out of attempts has learned that the relay is not answering, which is a perfectly good False. Either way, write it down, along with the worst-case time the function can take: with base 0.2, cap 5 and four attempts, the three waits are at most 0.2 + 0.4 + 0.8 = 1.4 seconds. Invalid settings deserve an early, loud failure too: max_attempts=0 would mean never calling at all, so raise ValueError before doing anything.",
    },
    {
      type: "text",
      content:
        "5. Testing retries deterministically. Tests that really sleep are slow, and tests that use real randomness can't assert exact delays. Inject both. What failure is reproduced? A scripted sequence: ConnectionError, TimeoutError, then success. How is it controlled? A fake fetch that raises from a list, a fake sleep that records each delay without waiting, and a rand that returns a fixed number. What behaviour is verified? The number of calls, the exact delays, and the result or error. Which assertions establish it? Call count, the recorded delays, and pytest.raises for exhaustion. What could mislead? Patching asyncio.sleep globally can also speed up code you didn't mean to change, and asserting only the final result would pass an implementation that retries ten times or sleeps after the last attempt.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest

from relay import fetch_with_retry


class Scripted:
    """An async fetch that raises the given errors in order, then answers."""

    def __init__(self, *errors: BaseException, answer: str = "ok"):
        self.errors, self.answer, self.calls = list(errors), answer, 0

    async def __call__(self) -> str:
        self.calls += 1
        if self.errors:
            raise self.errors.pop(0)
        return self.answer


def run(fetch, **settings):
    delays: list[float] = []

    async def fake_sleep(seconds: float) -> None:
        delays.append(seconds)               # record, don't wait

    result = asyncio.run(fetch_with_retry(fetch, sleep=fake_sleep, rand=lambda: 1.0, **settings))
    return result, delays


def test_recovers_after_two_transient_failures():
    fetch = Scripted(ConnectionError("refused"), TimeoutError("slow"))
    result, delays = run(fetch, base=0.2, cap=5.0)
    assert result == "ok"
    assert fetch.calls == 3
    assert delays == pytest.approx([0.2, 0.4])


def test_exhaustion_reraises_without_a_final_sleep():
    fetch = Scripted(*(ConnectionError(f"refused {n}") for n in range(9)))
    with pytest.raises(ConnectionError, match="refused 3"):
        run(fetch, max_attempts=4)
    assert fetch.calls == 4


def test_a_bug_is_not_retried():
    fetch = Scripted(TypeError("bad argument"))
    with pytest.raises(TypeError):
        run(fetch)
    assert fetch.calls == 1`,
      explanation:
        "Executable with pytest. Nothing here waits for a real clock, so the tests take milliseconds and give the same answer every run. The second test checks the call count as well as the error, which is what catches an extra attempt.",
    },
    {
      type: "text",
      content:
        "6. Debrief. Retries turn brief transient failures into short delays instead of false alarms, but only when they are bounded and selective. Retry an explicit list of transient errors, never bugs or cancellation; count attempts precisely; space them with capped exponential backoff and jitter; and decide what exhaustion returns. Later on the trail, The Success Nobody Heard About shows what happens when many retrying layers multiply each other, and Don't Multiply the Damage adds retry budgets that limit retries across a whole service.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "PRINCIPLE: Retry on purpose. Know which failures are worth another try, how many tries you'll make, how long the waits can get, and what the caller receives when you give up.",
    },
  ],
  simulationId: "sim-silent-relay",
  quizId: "quiz-silent-relay",
  tags: ["retries", "backoff", "jitter", "transient-failures", "asyncio", "pytest"],
  published: true,
  version: 1,
});
