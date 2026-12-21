import { LessonSchema } from "../../schemas/lesson";

export const yesterdaysWeatherLesson = LessonSchema.parse({
  id: "lesson-yesterdays-weather",
  slug: "yesterdays-weather",
  title: "Yesterday's Weather Report",
  summary:
    "A cache makes the route planner fast and the forecast wrong. Memoize deterministic work with functools.lru_cache, and recognize when a cached answer silently goes stale.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-yesterdays-weather",
  estimatedMinutes: 25,
  learningObjectives: [
    "Explain memoization, cache hits and misses, and why the function must be deterministic",
    "Pass only hashable arguments to a cached function, converting where needed",
    "Choose a cache size, and clear the cache when its inputs change",
    "Recognize stale external state and per-process caches, and keep live checks uncached",
    "Explain why @lru_cache on an async function caches a coroutine, not a result",
  ],
  prerequisites: ["Python functions and decorators", "async/await fundamentals", "Basic pytest usage"],
  content: [
    {
      type: "text",
      content:
        "The weather station at Mesa publishes travel advisories. Each one needs the fastest route between two towns, worked out from the trail map, and the same few routes are asked for thousands of times a day. A developer adds @functools.lru_cache to the route function and the advisories become instant. Pleased, they add it to two more functions: the one that fetches the current forecast from the weather service, and the one that asks whether the telegraph relay is healthy. That afternoon a dust storm closes the eastern trail. The advisories keep showing yesterday's clear skies, and the watch keeps reporting the relay healthy for hours after it went down. The same decorator was right once and wrong twice.",
    },
    {
      type: "text",
      content:
        "1. Memoization. To memoize a function is to remember its result for each set of arguments, so a repeated call returns the stored result instead of doing the work again. A call whose arguments are already stored is a cache hit; one that has to do the work is a cache miss. functools.lru_cache adds memoization with one decorator. It is only correct when the function is deterministic: the same arguments must always produce the same result, and the function must have no side effects that callers rely on. The fastest route over a fixed map qualifies. The current forecast doesn't, because its answer depends on the world, not just on its arguments.",
    },
    {
      type: "code",
      language: "python",
      code: `import heapq
from functools import lru_cache

TRAILS = {
    "mesa": {"fort": 40, "gulch": 95},
    "fort": {"mesa": 40, "gulch": 30, "sage": 70},
    "gulch": {"mesa": 95, "fort": 30, "sage": 25},
    "sage": {"fort": 70, "gulch": 25},
}


@lru_cache(maxsize=256)
def fastest(start: str, end: str) -> int:
    """Minutes along the quickest trail (Dijkstra's algorithm)."""
    queue, done = [(0, start)], set()
    while queue:
        minutes, town = heapq.heappop(queue)
        if town == end:
            return minutes
        if town in done:
            continue
        done.add(town)
        for nxt, cost in TRAILS[town].items():
            heapq.heappush(queue, (minutes + cost, nxt))
    raise ValueError(f"no trail from {start} to {end}")


print(fastest("mesa", "sage"))      # 95: mesa -> fort -> gulch -> sage
print(fastest("mesa", "sage"))      # 95 again, from the cache
print(fastest.cache_info())         # CacheInfo(hits=1, misses=1, maxsize=256, currsize=1)`,
      explanation:
        "Executable. The first call computes the route (a miss); the second returns the stored answer (a hit). cache_info() reports hits, misses, the size limit and how many results are stored, which is how you check that a cache is doing anything.",
    },
    {
      type: "text",
      content:
        "2. Arguments must be hashable. lru_cache stores results in a dictionary keyed by the arguments, so every argument must be hashable: strings, numbers and tuples of those are; lists, dicts and sets aren't. Calling a cached function with a list raises TypeError: unhashable type: 'list'. When callers naturally pass a list, convert it to a tuple before it reaches the cached function. Two smaller details: keyword arguments are part of the key, so f(a=1, b=2) and f(b=2, a=1) may be stored separately; and with typed=True, f(3) and f(3.0) are kept apart.",
    },
    {
      type: "code",
      language: "python",
      code: `from functools import lru_cache

from trails import fastest


@lru_cache(maxsize=256)
def _journey(stops: tuple[str, ...]) -> int:
    return sum(fastest(a, b) for a, b in zip(stops, stops[1:]))


def journey(stops: list[str]) -> int:
    """Callers pass a list; the cache gets a hashable tuple."""
    return _journey(tuple(stops))


print(journey(["mesa", "fort", "sage"]))   # 95: 40 + 55
# _journey(["mesa", "fort"]) would raise TypeError: unhashable type: 'list'`,
      explanation:
        "Executable, with the previous example saved as trails.py. The public function keeps a friendly signature and converts to a tuple; the cached helper only ever sees hashable keys.",
    },
    {
      type: "text",
      content:
        "3. Capacity, eviction and invalidation. maxsize bounds how many results are kept, 128 by default. When the cache is full, the least recently used entry is evicted, meaning thrown away, to make room: that is the 'LRU' in the name. maxsize=None removes the limit, which is fine for a small fixed set of arguments and a slow memory leak for anything driven by user input. The cache has no notion of time: an entry lives until it is evicted or the cache is cleared. So when the data behind a deterministic function changes, for example the trail map is reloaded, you must invalidate the cache yourself by calling fastest.cache_clear(). Forgetting is a classic stale-cache bug.",
    },
    {
      type: "text",
      content:
        "4. Stale external state, and caches that live in one process. A function whose answer depends on the outside world, such as a forecast service, a database row, the clock or a dependency's health, is not deterministic, and memoizing it freezes the first answer. That is the storm the Mesa station missed. There is a second trap: the cache lives in one process's memory. A service running four worker processes has four separate caches that fill at different times and can give four different answers, and cache_clear() in one worker clears only that worker. If an answer must be shared or must expire, you need a different tool, such as a cache with an explicit time-to-live, or no cache at all.",
    },
    {
      type: "code",
      language: "python",
      code: `from functools import lru_cache

weather_service = {"mesa": "clear"}       # stands in for a live service


@lru_cache(maxsize=32)
def forecast_wrong(town: str) -> str:
    return weather_service[town]          # depends on the world, not just on town


print(forecast_wrong("mesa"))             # clear
weather_service["mesa"] = "dust storm"    # the world changes
print(forecast_wrong("mesa"))             # clear: yesterday's weather`,
      explanation:
        "Executable. The second call is a cache hit, so the function never looks at the service again. Nothing fails and nothing is logged; the answer is simply out of date.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Never memoize a live health check with lru_cache. Its whole purpose is to notice change, and a cache hit guarantees it won't. The watch would report the relay healthy, from memory, until the process restarts.",
    },
    {
      type: "text",
      content:
        "5. @lru_cache on an async function caches the wrong thing. Calling an async def function doesn't run it; it returns a coroutine object, which runs when awaited. lru_cache stores whatever the call returns, so it stores that coroutine. The first caller awaits it and gets the result. The next caller with the same arguments receives the same, already finished coroutine, and awaiting it again raises RuntimeError: cannot reuse already awaited coroutine. Even where that seems to work, it is still caching live data. For async code, cache the deterministic computation in a plain function, or use a cache designed for async.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from functools import lru_cache


@lru_cache(maxsize=32)
async def relay_status(relay: str) -> str:   # caches the coroutine object
    await asyncio.sleep(0)
    return "healthy"


async def main() -> None:
    print(await relay_status("dry-gulch"))   # healthy
    try:
        await relay_status("dry-gulch")      # same coroutine, already awaited
    except RuntimeError as error:
        print(error)                         # cannot reuse already awaited coroutine


asyncio.run(main())`,
      explanation:
        "Executable. The second call is a cache hit that returns the first call's coroutine, which has already run. This is the async version of the same mistake: caching something that was never a stable value.",
    },
    {
      type: "text",
      content:
        "6. Testing a cache. What is reproduced? Repeated calls, changed inputs, changed outside state. How is it controlled? Count calls to the expensive work with a small wrapper, and read cache_info(). What is verified? That a repeat is served from the cache, that invalidation really forgets, and that live functions are not cached at all. Which assertions establish it? Call counts and hit and miss numbers, plus a check that a live function returns the new value after the world changes. What could mislead? The cache is module-level state that survives between tests: a test can pass only because an earlier test warmed the cache, or fail because it did. Clear caches in a fixture so each test starts cold.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

import trails
from trails import fastest


@pytest.fixture(autouse=True)
def cold_cache():
    fastest.cache_clear()                  # every test starts with an empty cache
    yield
    fastest.cache_clear()


def test_repeat_is_a_hit():
    fastest("mesa", "sage")
    fastest("mesa", "sage")
    info = fastest.cache_info()
    assert (info.hits, info.misses) == (1, 1)


def test_reloading_the_map_needs_cache_clear(monkeypatch):
    assert fastest("mesa", "sage") == 95
    monkeypatch.setitem(trails.TRAILS["gulch"], "sage", 100)   # the storm
    monkeypatch.setitem(trails.TRAILS["sage"], "gulch", 100)
    assert fastest("mesa", "sage") == 95   # stale until invalidated
    fastest.cache_clear()
    assert fastest("mesa", "sage") == 110  # mesa -> fort -> sage`,
      explanation:
        "Executable with pytest, with the first example saved as trails.py. The second test documents the stale-cache behaviour on purpose: after the map changes, the cached answer survives until cache_clear() runs.",
    },
    {
      type: "text",
      content:
        "7. Debrief. lru_cache is a fine tool for deterministic, side-effect-free work with hashable arguments: route calculations, parsing, expensive pure functions. Bound it with maxsize, clear it when its inputs change, and remember each process keeps its own. Don't use it for anything that reads the outside world, above all live health checks, and don't put it on async functions. Measure with cache_info(), and start every test with a cold cache.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "PRINCIPLE: Cache answers, not observations. If the result could change without the arguments changing, a memo will eventually lie to you.",
    },
  ],
  simulationId: "sim-yesterdays-weather",
  quizId: "quiz-yesterdays-weather",
  tags: ["caching", "lru-cache", "memoization", "functools", "asyncio", "pytest"],
  published: true,
  version: 1,
});
