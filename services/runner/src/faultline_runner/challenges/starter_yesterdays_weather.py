import heapq
from collections.abc import Awaitable, Callable
from functools import lru_cache

ROUTES: dict[str, dict[str, int]] = {
    "mesa": {"fort": 40, "gulch": 95},
    "fort": {"mesa": 40, "gulch": 30, "sage": 70},
    "gulch": {"mesa": 95, "fort": 30, "sage": 25},
    "sage": {"fort": 70, "gulch": 25},
}


def compute_travel_time(start: str, end: str) -> int:
    """Given, and slow in real life: minutes along the quickest route in ROUTES.

    Raises KeyError for an unknown town and ValueError if end can't be reached.
    """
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


def travel_time(start: str, end: str) -> int:
    """compute_travel_time(start, end), memoized with lru_cache(maxsize=256)."""
    pass


def route_plan(stops: list[str]) -> int:
    """Total minutes visiting stops in order, e.g. ["mesa", "fort", "sage"].

    Callers pass a list. A repeated plan must not recompute any route.
    """
    pass


def reload_routes(new_routes: dict[str, dict[str, int]]) -> None:
    """Replace ROUTES; no answer computed from the old map may survive."""
    pass


async def current_forecast(fetch: Callable[[], Awaitable[str]]) -> str:
    """Live data: return await fetch(). Never cache this."""
    pass
