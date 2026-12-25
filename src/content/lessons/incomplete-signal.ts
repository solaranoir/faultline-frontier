import { LessonSchema } from "../../schemas/lesson";

/** Issue 324: the partial-failures section of Redundancy Is Not Resilience, expanded into a completeness-contract lesson. */
export const incompleteSignalLesson = LessonSchema.parse({
  id: "lesson-incomplete-signal",
  slug: "incomplete-signal",
  title: "An Incomplete Signal: Partial Results and Completeness Contracts",
  summary:
    "A forecast combines three providers and one doesn't answer. Write the contract first: which sources are expected, what counts as fresh and valid, and why each missing one is missing. Then keep bugs and cancellation out of the 'missing' column, and decide what happens when nothing answers.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-report-whats-missing",
  estimatedMinutes: 30,
  learningObjectives: [
    "Define expected sources in the contract, independently of which providers are configured or happen to respond.",
    "Report every expected source as present or missing with a reason: not configured, timed out, failed, invalid or stale.",
    "Handle expected failures without swallowing cancellation or programming errors, and explain asyncio.gather's exception behaviour.",
    "Apply per-provider timeouts under an overall deadline, and define the all-providers-failed policy.",
    "Assert on awaits with AsyncMock alongside the response itself.",
  ],
  prerequisites: [
    "Fail Closed or Degrade Gracefully?",
    "Last Dispatch: Building a Resilient Async Client",
    "Terms of the Treaty: Service Contracts and Compatibility",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The propagation forecast combines solar data, geomagnetic readings and a propagation model. Last Dispatch taught the mechanics of calling several services under one deadline and keeping timeouts, failures and bugs apart. Fail Closed or Degrade Gracefully? covered when degrading is acceptable at all. This lesson is the contract in between: what a partial answer must say so a consumer can tell it from a complete one.",
    },
    {
      type: "text",
      content:
        "1. Expected sources come from the contract. The naive version reports whatever answered: if the geomagnetic provider is missing from the configuration, the response has two sources, no 'missing' entry, and complete = True. The set of expected sources must come from the contract (the forecast needs solar, geomagnetic and propagation), not from the providers that happen to be configured or to respond. Then every expected source ends up in exactly one place: data, or missing with a reason. Reasons are part of the contract: not-configured (a deployment problem), timeout (slow, may recover), error (the provider refused or the connection failed), invalid (the answer has the wrong shape) and stale (older than the freshness limit). A provider that isn't in the contract is never called.",
    },
    {
      type: "text",
      content:
        "2. What asyncio.gather does with errors. gather without options raises the first exception and returns, but the other awaitables keep running. Nothing cancels them. gather(return_exceptions=True) never raises: a KeyError from a bug sits in the results list beside real data, where code written to look for TimeoutError will miss it. Neither is a policy on its own. Catch the failures the contract expects inside each call, and let everything else raise.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest


def test_gather_raises_the_first_error_and_leaves_the_rest_running():
    finished = []

    async def slow(name):
        await asyncio.sleep(0.05)
        finished.append(name)

    async def broken():
        raise KeyError("sfi")

    async def main():
        with pytest.raises(KeyError):
            await asyncio.gather(slow("solar"), broken(), slow("propagation"))
        assert finished == []                     # gather returned; the others still run
        await asyncio.sleep(0.1)
        assert finished == ["solar", "propagation"]

    asyncio.run(main())


def test_return_exceptions_hides_bugs_among_results():
    async def broken():
        raise KeyError("sfi")

    async def main():
        return await asyncio.gather(broken(), asyncio.sleep(0, "ok"), return_exceptions=True)

    results = asyncio.run(main())
    assert isinstance(results[0], KeyError) and results[1] == "ok"   # a bug, filed as a result`,
      explanation:
        "After gather raises, solar and propagation are still running and finish 100 ms later. With return_exceptions=True, the bug is just another result.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from dataclasses import dataclass, field


class ProviderError(Exception):
    """A failure the contract expects, such as a quota or an outage."""


class NoSources(Exception):
    """Policy: a forecast with no data at all is an error, not a degraded answer."""


@dataclass(frozen=True)
class Reading:
    value: object
    as_of: float


@dataclass
class Forecast:
    data: dict[str, object] = field(default_factory=dict)
    missing: dict[str, str] = field(default_factory=dict)   # source -> reason

    @property
    def complete(self) -> bool:
        return not self.missing


EXPECTED = ("solar", "geomagnetic", "propagation")             # the contract, not the config


async def forecast(providers, *, timeout: float, max_age: float, now) -> Forecast:
    result = Forecast()

    async def call(name):
        try:
            async with asyncio.timeout(timeout):
                reading = await providers[name]()
        except TimeoutError:
            result.missing[name] = "timeout"
        except (ProviderError, ConnectionError):
            result.missing[name] = "error"
        else:                                                  # any other exception is a bug
            if now() - reading.as_of > max_age:
                result.missing[name] = "stale"
            else:
                result.data[name] = reading.value

    configured = [name for name in EXPECTED if name in providers]
    async with asyncio.TaskGroup() as group:                   # a bug cancels the siblings
        for name in configured:
            group.create_task(call(name))
    for name in EXPECTED:
        if name not in configured:
            result.missing[name] = "not-configured"
    result.data = {n: result.data[n] for n in EXPECTED if n in result.data}
    result.missing = {n: result.missing[n] for n in EXPECTED if n in result.missing}
    if not result.data:
        raise NoSources(result.missing)
    return result`,
      explanation:
        "Each call catches only TimeoutError, ProviderError and ConnectionError, and checks freshness against an injected clock. Anything else propagates, and TaskGroup cancels the sibling calls. Results are put back in contract order, so the response doesn't depend on which provider answered first. An answer with no data at all raises NoSources: that's this endpoint's all-providers-failed policy, chosen deliberately instead of an empty 200.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from unittest.mock import AsyncMock

import pytest
from forecast import NoSources, ProviderError, Reading, forecast

NOW = 1_000.0


def run(providers):
    return asyncio.run(forecast(providers, timeout=0.05, max_age=60, now=lambda: NOW))


async def never_answers():
    await asyncio.Event().wait()


def test_every_expected_source_is_accounted_for():
    solar = AsyncMock(return_value=Reading({"sfi": 142}, NOW - 5))
    debug = AsyncMock(return_value=Reading("noise", NOW))
    providers = {
        "solar": solar,
        "geomagnetic": AsyncMock(side_effect=never_answers),
        "debug": debug,                                           # configured, not expected
    }
    result = run(providers)
    assert result.data == {"solar": {"sfi": 142}}
    assert result.missing == {"geomagnetic": "timeout", "propagation": "not-configured"}
    assert result.complete is False
    solar.assert_awaited_once_with()                              # awaited, not merely called
    debug.assert_not_awaited()


def test_stale_and_failed_sources_are_missing_with_a_reason():
    result = run({
        "solar": AsyncMock(return_value=Reading(142, NOW - 61)),
        "geomagnetic": AsyncMock(side_effect=ProviderError("quota")),
        "propagation": AsyncMock(return_value=Reading(21.4, NOW - 60)),
    })
    assert result.data == {"propagation": 21.4}
    assert result.missing == {"solar": "stale", "geomagnetic": "error"}


def test_a_bug_is_raised_not_reported():
    with pytest.raises(ExceptionGroup) as info:
        run({"solar": AsyncMock(side_effect=KeyError("sfi")),
             "geomagnetic": AsyncMock(side_effect=never_answers)})
    assert info.group_contains(KeyError)


def test_no_data_at_all_is_an_error():
    with pytest.raises(NoSources):
        run({"solar": AsyncMock(side_effect=ConnectionError("reset"))})`,
      explanation:
        "AsyncMock makes each provider an awaitable with a scripted result. assert_awaited_once_with() proves the call actually ran, not just that the coroutine was created. assert_not_awaited() proves the unexpected debug provider was never touched. The behavioural assertions on data and missing come first; the await assertions back them up.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Never catch CancelledError, or a bare Exception, to 'report a source as missing'. Cancellation means the caller has given up on the whole forecast: swallowing it keeps work running for nobody. A broad except turns a typo into a permanently missing source that every dashboard shows as an outage.",
    },
    {
      type: "text",
      content:
        "3. Two clocks of patience. A per-provider timeout stops one slow dependency from holding the response hostage. An overall deadline bounds the whole answer, including the time spent waiting for the slowest provider that is still inside its own timeout. When the deadline passes, the calls still running are cancelled and reported as missing with reason deadline, which is different from a provider timing out. Freshness is a third limit, on the data rather than the call: a reading that arrives on time but was measured an hour ago is stale. Judge it when the reading arrives, by an injected clock, so tests can control it.",
    },
    {
      type: "text",
      content:
        "20-MINUTE LAB: Report What's Missing, a graded challenge in the Proving Grounds. Implement assemble(expected, providers, timeout, deadline, max_age, clock). Every expected source must end up in data or in missing with its reason. Bugs must propagate with the other calls cancelled, cancellation must reach every call, and a report with no data raises NoSourcesError. The tests use AsyncMock providers and check awaits, cancellation and timing.",
    },
    {
      type: "text",
      content:
        "4. Debrief. A partial result is a promise about what's missing, so the contract has to name what should be there. Keep expected failures (timeout, refusal, stale data) in the response, and keep unexpected ones (bugs, cancellation) out of it. Decide the empty case on purpose. The next lesson moves from the requests a service makes to the resources it holds open while making them.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: An endpoint calls three providers and one times out. What should the response look like? It depends on the endpoint's contract. If partial results are allowed, return the data that arrived, list every missing expected source with a reason (timeout, error, stale, not configured), and include a completeness flag or status so consumers can tell. If the contract requires all three, fail. Follow-up: how do you avoid hiding bugs? Catch only the failures the contract expects, inside each call; let any other exception propagate and cancel the siblings. Never swallow CancelledError.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A degraded answer is only honest if it says what it left out. Name the expected sources in the contract, and give every missing one a reason.",
    },
  ],
  simulationId: "sim-incomplete-signal",
  quizId: "quiz-incomplete-signal",
  tags: ["partial-results", "completeness", "asyncio", "mocking", "graceful-degradation"],
  published: true,
  version: 1,
});
