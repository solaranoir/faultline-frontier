import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Yesterday's Weather Report (issue 287): memoizing the right function with lru_cache. */
export const yesterdaysWeatherChallenge = CodingChallengeSchema.parse({
  "id": "challenge-yesterdays-weather",
  "title": "Yesterday's Weather Report: Cache the Routes, Not the Forecast",
  "description": "Memoize a deterministic route calculation with lru_cache, accept lists from callers, clear the cache when the map changes, and keep the live forecast uncached.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import heapq\nfrom collections.abc import Awaitable, Callable\nfrom functools import lru_cache\n\nROUTES: dict[str, dict[str, int]] = {\n    \"mesa\": {\"fort\": 40, \"gulch\": 95},\n    \"fort\": {\"mesa\": 40, \"gulch\": 30, \"sage\": 70},\n    \"gulch\": {\"mesa\": 95, \"fort\": 30, \"sage\": 25},\n    \"sage\": {\"fort\": 70, \"gulch\": 25},\n}\n\n\ndef compute_travel_time(start: str, end: str) -> int:\n    \"\"\"Given, and slow in real life: minutes along the quickest route in ROUTES.\n\n    Raises KeyError for an unknown town and ValueError if end can't be reached.\n    \"\"\"\n    if start not in ROUTES or end not in ROUTES:\n        raise KeyError(start if start not in ROUTES else end)\n    queue, done = [(0, start)], set()\n    while queue:\n        minutes, town = heapq.heappop(queue)\n        if town == end:\n            return minutes\n        if town in done:\n            continue\n        done.add(town)\n        for nxt, cost in ROUTES[town].items():\n            heapq.heappush(queue, (minutes + cost, nxt))\n    raise ValueError(f\"no route from {start} to {end}\")\n\n\ndef travel_time(start: str, end: str) -> int:\n    \"\"\"compute_travel_time(start, end), memoized with lru_cache(maxsize=256).\"\"\"\n    pass\n\n\ndef route_plan(stops: list[str]) -> int:\n    \"\"\"Total minutes visiting stops in order, e.g. [\"mesa\", \"fort\", \"sage\"].\n\n    Callers pass a list. A repeated plan must not recompute any route.\n    \"\"\"\n    pass\n\n\ndef reload_routes(new_routes: dict[str, dict[str, int]]) -> None:\n    \"\"\"Replace ROUTES; no answer computed from the old map may survive.\"\"\"\n    pass\n\n\nasync def current_forecast(fetch: Callable[[], Awaitable[str]]) -> str:\n    \"\"\"Live data: return await fetch(). Never cache this.\"\"\"\n    pass\n",
  "instructions": "compute_travel_time(start, end) is given: it finds the quickest route over the module-level ROUTES map, and in real life it is slow. Implement four functions. travel_time(start, end) returns compute_travel_time(start, end), memoized with functools.lru_cache(maxsize=256), so a repeated pair of towns is computed once. route_plan(stops) takes a list of towns and returns the total minutes visiting them in order; a repeated plan must not recompute any route, and the caller's list must not change. reload_routes(new_routes) replaces ROUTES, and afterwards no answer computed from the old map may be returned. current_forecast(fetch) returns await fetch(): it reads live data and must never be cached. The tests count calls to compute_travel_time and read cache_info(). Keep the names and signatures.",
  "expectedFunction": "travel_time",
  "hints": [
    "Decorate travel_time with @lru_cache(maxsize=256). It reads compute_travel_time by name at call time, so keep calling it that way.",
    "Lists can't be cache keys. Convert the stops to a tuple and pass that to a cached helper.",
    "In reload_routes, reassign the module's ROUTES (global ROUTES) and call cache_clear() on every cache that holds route answers."
  ],
  "timeLimitSeconds": 5,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "correct",
      "name": "Correct travel times",
      "description": "mesa to sage is 95 minutes and fort to sage is 55; an unknown town raises KeyError.",
      "visibility": "public",
      "testId": "weather_travel_time_correct",
      "points": 15
    },
    {
      "id": "memoized",
      "name": "Routes are memoized",
      "description": "Three identical requests compute the route once: 2 hits, 1 miss, maxsize 256.",
      "visibility": "public",
      "testId": "weather_travel_time_memoized",
      "points": 25
    },
    {
      "id": "lists",
      "name": "Plans accept lists",
      "description": "route_plan takes a list, a repeated plan computes nothing new, and the caller's list is unchanged.",
      "visibility": "public",
      "testId": "weather_route_plan_accepts_lists",
      "points": 20
    },
    {
      "id": "forecast",
      "name": "The forecast stays live",
      "description": "Three awaits of current_forecast return three fresh readings, including the dust storm.",
      "visibility": "public",
      "testId": "weather_forecast_never_cached",
      "points": 15
    },
    {
      "id": "reload",
      "name": "Reloading invalidates",
      "description": "After the gulch to sage trail closes, travel_time and route_plan both return the new 110 minutes.",
      "visibility": "hidden",
      "testId": "weather_reload_invalidates",
      "points": 25
    }
  ],
  "tags": [
    "caching",
    "lru-cache",
    "functools",
    "asyncio"
  ]
});
