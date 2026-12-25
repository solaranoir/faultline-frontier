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
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    )
    return 2 * 6371.0 * math.asin(math.sqrt(h))


def _number(x: object) -> bool:
    return isinstance(x, int | float) and not isinstance(x, bool)


class Route:
    _CACHED = ("distance_km", "bounding_box", "_profile")

    def __init__(
        self, waypoints: Iterable[Point], lookup: Callable[[tuple[Point, ...]], list[float]]
    ) -> None:
        self._waypoints = self._checked(waypoints)
        self._lookup = lookup
        self._lock = threading.Lock()
        self.calculations = {"distance_km": 0, "bounding_box": 0, "elevation_profile": 0}

    @staticmethod
    def _checked(waypoints: Iterable[Point]) -> tuple[Point, ...]:
        points = tuple(tuple(p) for p in waypoints)  # a private, immutable copy
        for p in points:
            if (
                len(p) != 2
                or not all(map(_number, p))
                or not (-90 <= p[0] <= 90 and -180 <= p[1] <= 180)
            ):
                raise ValueError(f"not a (lat, lon) waypoint: {p!r}")
        return points

    @property
    def waypoints(self) -> tuple[Point, ...]:
        return self._waypoints

    def add_waypoint(self, point: Point) -> None:
        self.replace_waypoints([*self._waypoints, point])

    def replace_waypoints(self, waypoints: Iterable[Point]) -> None:
        points = self._checked(waypoints)
        with self._lock:
            self._waypoints = points
            self.invalidate()

    def invalidate(self) -> None:
        for name in self._CACHED:
            self.__dict__.pop(name, None)

    @cached_property
    def distance_km(self) -> float:
        self.calculations["distance_km"] += 1
        return sum(
            haversine_km(a, b) for a, b in zip(self._waypoints, self._waypoints[1:], strict=False)
        )

    @cached_property
    def bounding_box(self) -> tuple[float, float, float, float]:
        self.calculations["bounding_box"] += 1
        if not self._waypoints:
            raise ValueError("an empty route has no bounding box")  # an exception is never cached
        lats = [p[0] for p in self._waypoints]
        lons = [p[1] for p in self._waypoints]
        return min(lats), min(lons), max(lats), max(lons)

    @property
    def elevation_profile(self) -> list[float]:
        """Computed once per set of waypoints, even when many threads ask at once."""
        profile = self.__dict__.get("_profile")
        if profile is not None:
            return profile
        with self._lock:
            if "_profile" not in self.__dict__:
                self.calculations["elevation_profile"] += 1
                self.__dict__["_profile"] = self._lookup(self._waypoints)
            return self.__dict__["_profile"]
