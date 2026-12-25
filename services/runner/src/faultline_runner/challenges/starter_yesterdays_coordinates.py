"""Yesterday's Coordinates: derived state that knows when it's stale (issue 324).

cached_property stores its result in the instance __dict__ on first access and
never looks at the inputs again; correctness comes from invalidating it whenever
an input changes. Since Python 3.12 it has no lock, so a value that must be
computed once per instance under threads needs its own.
"""

import math
import threading
from collections.abc import Callable, Iterable
from functools import cached_property

Point = tuple[float, float]


def haversine_km(a: Point, b: Point) -> float:
    """Supplied: great-circle distance between two (lat, lon) points in degrees."""
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * 6371.0 * math.asin(math.sqrt(h))


def _number(x: object) -> bool:
    return isinstance(x, int | float) and not isinstance(x, bool)


class Route:
    def __init__(self, waypoints: Iterable[Point], lookup: Callable[[tuple[Point, ...]], list[float]]) -> None:
        # TODO: keep a private, immutable copy of the waypoints (ValueError for anything that
        # isn't a (lat, lon) pair of numbers in range); keep lookup for elevation_profile.
        self.calculations = {"distance_km": 0, "bounding_box": 0, "elevation_profile": 0}
        raise NotImplementedError

    @property
    def waypoints(self) -> tuple[Point, ...]:
        raise NotImplementedError  # TODO: read-only

    def add_waypoint(self, point: Point) -> None:
        raise NotImplementedError  # TODO: change the inputs, and invalidate what depends on them

    def replace_waypoints(self, waypoints: Iterable[Point]) -> None:
        raise NotImplementedError  # TODO

    def invalidate(self) -> None:
        raise NotImplementedError  # TODO: drop every cached value; safe before any is computed

    @cached_property
    def distance_km(self) -> float:
        self.calculations["distance_km"] += 1
        raise NotImplementedError  # TODO: sum of haversine_km over consecutive waypoints

    @cached_property
    def bounding_box(self) -> tuple[float, float, float, float]:
        self.calculations["bounding_box"] += 1
        raise NotImplementedError  # TODO: (min lat, min lon, max lat, max lon); ValueError if empty

    @property
    def elevation_profile(self) -> list[float]:
        # TODO: self._lookup(waypoints), called once per set of waypoints even when many
        # threads ask at the same moment. cached_property has no lock since Python 3.12.
        raise NotImplementedError
