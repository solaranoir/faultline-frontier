"""Grading tests for challenge-yesterdays-weather. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Every test starts with the original map and every lru_cache in the solution
cleared, and counts calls to compute_travel_time to see what was cached.
"""

import asyncio
import copy

import pytest
import solution

ORIGINAL = copy.deepcopy(solution.ROUTES)


def clear_caches():
    for value in list(vars(solution).values()):
        if callable(getattr(value, "cache_clear", None)):
            value.cache_clear()


@pytest.fixture(autouse=True)
def counted(monkeypatch):
    solution.ROUTES = copy.deepcopy(ORIGINAL)
    clear_caches()
    real = solution.compute_travel_time
    calls = []

    def counting(start, end):
        calls.append((start, end))
        return real(start, end)

    monkeypatch.setattr(solution, "compute_travel_time", counting)
    yield calls
    solution.ROUTES = copy.deepcopy(ORIGINAL)
    clear_caches()


def test_weather_travel_time_correct(counted):
    assert solution.travel_time("mesa", "sage") == 95  # mesa -> fort -> gulch -> sage
    assert solution.travel_time("fort", "sage") == 55
    assert solution.travel_time("sage", "mesa") == 95
    with pytest.raises(KeyError):
        solution.travel_time("mesa", "atlantis")


def test_weather_travel_time_memoized(counted):
    for _ in range(3):
        assert solution.travel_time("mesa", "sage") == 95
    assert counted == [("mesa", "sage")], "the route should be computed once"
    info = solution.travel_time.cache_info()
    assert (info.hits, info.misses) == (2, 1)
    assert solution.travel_time.cache_parameters()["maxsize"] == 256
    solution.travel_time("sage", "mesa")
    assert len(counted) == 2, "a different pair of towns is a different key"


def test_weather_route_plan_accepts_lists(counted):
    stops = ["mesa", "fort", "sage"]
    assert solution.route_plan(stops) == 95  # 40 + 55
    computed = len(counted)
    assert solution.route_plan(list(stops)) == 95
    assert len(counted) == computed, "a repeated plan must not recompute routes"
    assert stops == ["mesa", "fort", "sage"], "don't change the caller's list"
    assert solution.route_plan(["sage", "gulch", "fort", "mesa"]) == 25 + 30 + 40


def test_weather_forecast_never_cached():
    readings = iter(["clear", "dust storm", "clear"])

    async def fetch():
        return next(readings)

    async def three_rounds():
        return [await solution.current_forecast(fetch) for _ in range(3)]

    assert asyncio.run(three_rounds()) == ["clear", "dust storm", "clear"]


def test_weather_reload_invalidates(counted):
    assert solution.travel_time("mesa", "sage") == 95
    assert solution.route_plan(["mesa", "sage"]) == 95
    storm = copy.deepcopy(ORIGINAL)
    storm["gulch"]["sage"] = storm["sage"]["gulch"] = 100  # the trail closes
    solution.reload_routes(storm)
    assert solution.ROUTES["gulch"]["sage"] == 100
    assert solution.travel_time("mesa", "sage") == 110  # mesa -> fort -> sage
    assert solution.route_plan(["mesa", "sage"]) == 110
    assert solution.travel_time.cache_info().currsize <= 256
