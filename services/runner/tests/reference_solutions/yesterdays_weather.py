import heapq
from collections.abc import Awaitable, Callable
from functools import lru_cache
from itertools import pairwise

ROUTES: dict[str, dict[str, int]] = {
    "mesa": {"fort": 40, "gulch": 95},
    "fort": {"mesa": 40, "gulch": 30, "sage": 70},
    "gulch": {"mesa": 95, "fort": 30, "sage": 25},
    "sage": {"fort": 70, "gulch": 25},
}


def compute_travel_time(start: str, end: str) -> int:
    if start not in ROUTES or end not in ROUTES:
        raise KeyError(start if start not in ROUTES else end)
    queue, done = [(0, start)], set()
    while queue:
        minutes, town = heapq.heappop(queue)
        if town == end:
            return minutes
        if town in done:
            continue
        done.add(town)
        for nxt, cost in ROUTES[town].items():
            heapq.heappush(queue, (minutes + cost, nxt))
    raise ValueError(f"no route from {start} to {end}")


@lru_cache(maxsize=256)
def travel_time(start: str, end: str) -> int:
    return compute_travel_time(start, end)


@lru_cache(maxsize=256)
def _plan(stops: tuple[str, ...]) -> int:
    return sum(travel_time(a, b) for a, b in pairwise(stops))


def route_plan(stops: list[str]) -> int:
    return _plan(tuple(stops))


def reload_routes(new_routes: dict[str, dict[str, int]]) -> None:
    global ROUTES
    ROUTES = new_routes
    travel_time.cache_clear()
    _plan.cache_clear()


async def current_forecast(fetch: Callable[[], Awaitable[str]]) -> str:
    return await fetch()
