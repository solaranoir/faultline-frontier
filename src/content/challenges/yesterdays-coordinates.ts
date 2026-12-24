import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Yesterday's Coordinates: Cached Properties, Derived State, and Invalidation (issue 324). */
export const yesterdaysCoordinatesChallenge = CodingChallengeSchema.parse({
  "id": "challenge-yesterdays-coordinates",
  "title": "Yesterday's Coordinates: Derived State That Stays True",
  "description": "Cache a route's derived values, invalidate them on every change, protect them from mutable inputs, never cache a failure, and compute an expensive value once under threads.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Yesterday's Coordinates: derived state that knows when it's stale (issue 324).\n\ncached_property stores its result in the instance __dict__ on first access and\nnever looks at the inputs again; correctness comes from invalidating it whenever\nan input changes. Since Python 3.12 it has no lock, so a value that must be\ncomputed once per instance under threads needs its own.\n\"\"\"\n\nimport math\nimport threading\nfrom collections.abc import Callable, Iterable\nfrom functools import cached_property\n\nPoint = tuple[float, float]\n\n\ndef haversine_km(a: Point, b: Point) -> float:\n    \"\"\"Supplied: great-circle distance between two (lat, lon) points in degrees.\"\"\"\n    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))\n    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2\n    return 2 * 6371.0 * math.asin(math.sqrt(h))\n\n\ndef _number(x: object) -> bool:\n    return isinstance(x, int | float) and not isinstance(x, bool)\n\n\nclass Route:\n    def __init__(self, waypoints: Iterable[Point], lookup: Callable[[tuple[Point, ...]], list[float]]) -> None:\n        # TODO: keep a private, immutable copy of the waypoints (ValueError for anything that\n        # isn't a (lat, lon) pair of numbers in range); keep lookup for elevation_profile.\n        self.calculations = {\"distance_km\": 0, \"bounding_box\": 0, \"elevation_profile\": 0}\n        raise NotImplementedError\n\n    @property\n    def waypoints(self) -> tuple[Point, ...]:\n        raise NotImplementedError  # TODO: read-only\n\n    def add_waypoint(self, point: Point) -> None:\n        raise NotImplementedError  # TODO: change the inputs, and invalidate what depends on them\n\n    def replace_waypoints(self, waypoints: Iterable[Point]) -> None:\n        raise NotImplementedError  # TODO\n\n    def invalidate(self) -> None:\n        raise NotImplementedError  # TODO: drop every cached value; safe before any is computed\n\n    @cached_property\n    def distance_km(self) -> float:\n        self.calculations[\"distance_km\"] += 1\n        raise NotImplementedError  # TODO: sum of haversine_km over consecutive waypoints\n\n    @cached_property\n    def bounding_box(self) -> tuple[float, float, float, float]:\n        self.calculations[\"bounding_box\"] += 1\n        raise NotImplementedError  # TODO: (min lat, min lon, max lat, max lon); ValueError if empty\n\n    @property\n    def elevation_profile(self) -> list[float]:\n        # TODO: self._lookup(waypoints), called once per set of waypoints even when many\n        # threads ask at the same moment. cached_property has no lock since Python 3.12.\n        raise NotImplementedError\n",
  "instructions": "Implement Route(waypoints, lookup). Keep a private, immutable copy of the waypoints, each a (lat, lon) pair of numbers (not bools) with lat from -90 to 90 and lon from -180 to 180; raise ValueError otherwise. waypoints is a read-only property returning the tuple. distance_km (the sum of haversine_km over consecutive waypoints) and bounding_box ((min lat, min lon, max lat, max lon), ValueError for an empty route) are cached_property values that keep incrementing calculations as given. add_waypoint(point) and replace_waypoints(points) change the inputs and invalidate every cached value; a rejected change leaves the waypoints and the cache untouched. invalidate() drops every cached value, including the elevation profile, and does nothing else; it's safe before anything was computed. elevation_profile returns lookup(waypoints), calling lookup once per set of waypoints even when many threads ask at the same moment, and counts each call in calculations[\"elevation_profile\"].",
  "expectedFunction": "Route",
  "hints": [
    "self.__dict__.pop(name, None) invalidates a cached_property whether or not it has been computed.",
    "Validate the new waypoints before invalidating anything.",
    "cached_property has no lock since Python 3.12: guard the profile with a threading.Lock and check again inside it."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "once",
      "name": "Computed once",
      "description": "Repeated reads compute each value once.",
      "visibility": "public",
      "testId": "yc_computed_once",
      "points": 10
    },
    {
      "id": "invalidation",
      "name": "Invalidation",
      "description": "Adding, replacing and invalidating recompute exactly when needed.",
      "visibility": "public",
      "testId": "yc_invalidation",
      "points": 15
    },
    {
      "id": "mutable",
      "name": "Mutable input",
      "description": "The caller's list can't change the route; waypoints is read-only.",
      "visibility": "public",
      "testId": "yc_mutable_input",
      "points": 15
    },
    {
      "id": "failure",
      "name": "A failed calculation",
      "description": "An empty route's bounding box raises each time and is never cached.",
      "visibility": "public",
      "testId": "yc_failed_calculation",
      "points": 10
    },
    {
      "id": "independent",
      "name": "Independent instances",
      "description": "Each route caches its own values.",
      "visibility": "hidden",
      "testId": "yc_independent_instances",
      "points": 10
    },
    {
      "id": "threads",
      "name": "Eight threads",
      "description": "Eight threads at once compute the profile once.",
      "visibility": "hidden",
      "testId": "yc_thread_safe_profile",
      "points": 15
    },
    {
      "id": "only-cached",
      "name": "Only the cache",
      "description": "invalidate() drops cached values and nothing else.",
      "visibility": "hidden",
      "testId": "yc_invalidate_only_cached",
      "points": 10
    },
    {
      "id": "validation",
      "name": "Rejected changes",
      "description": "Bad waypoints are refused without touching the cache.",
      "visibility": "hidden",
      "testId": "yc_validation",
      "points": 15
    }
  ],
  "tags": [
    "functools",
    "caching",
    "invalidation",
    "threading",
    "python"
  ]
});
