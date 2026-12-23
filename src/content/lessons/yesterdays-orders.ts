import { LessonSchema } from "../../schemas/lesson";

/** Issue 330: the caching material from The Out-of-Order Outpost, corrected and expanded. */
export const yesterdaysOrdersLesson = LessonSchema.parse({
  id: "lesson-yesterdays-orders",
  slug: "yesterdays-orders",
  title: "Yesterday's Orders: Version-Aware Caching",
  summary:
    "The Outpost cached its retry policy by version, so it seemed safe, until one request changed the cached dict and every later request inherited the change. Decide what makes a cached answer safe, freeze what you cache, look up the current version separately, and know what lru_cache does with eviction, processes, async functions and tests.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-yesterdays-orders",
  estimatedMinutes: 30,
  learningObjectives: [
    "Explain when a cached answer is safe: an identity whose answer can't change, bounded staleness, or reliable invalidation",
    "Show that a versioned key doesn't stop callers from mutating a cached object, and return frozen values instead",
    "Separate discovering the current version from caching what a version names",
    "Describe lru_cache eviction, its per-process scope, and why it must not wrap an async function",
    "Share one in-flight async load between concurrent callers without caching failures",
    "Keep tests independent of module-level caches with fixtures that clear them",
  ],
  prerequisites: [
    "Carved in Stone: Dataclasses and Value Objects",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Outpost's order desk reads a retry policy on every request, and loading it takes a trip to the archive. Someone wrapped get_policy(version) in functools.lru_cache, on the reasoning that a version never changes, so its cache entry never goes stale. The reasoning held. Then one request set policy['max_retries'] = 0 'just for this call', and that request was holding the cached dict itself. Every request after it, for the rest of the day, ran yesterday's orders with no retries at all. This lesson works out what a cache actually needs to be safe.",
    },
    {
      type: "text",
      content:
        "1. When a cache is safe. The earlier version of this material said caching is safe only with versioned keys. That is too narrow and not enough. A cached answer is safe when one of three things is true. The key names something whose answer can't change: policy version 3, a file by its content hash, an event by ID. Staleness is bounded and acceptable: a status served for at most five seconds, chosen on purpose (a time to live, or TTL). Or every change reliably invalidates the entry, which is harder than it sounds across processes. A key like account_id meets none of these: the answer for 'ada' changes, and the cache keeps serving the old one. Even when the key qualifies, the cached value has to stay what it was, which section 2 is about.",
    },
    {
      type: "code",
      language: "python",
      code: `"""A cache is safe when the answer for a key can't change, or may be a little old."""

from functools import lru_cache

STATUS = {"ada": "active"}
LOADS = []


@lru_cache(maxsize=128)
def policy_by_version(version: int) -> tuple:
    LOADS.append(version)
    return {1: ("retries", 3), 2: ("retries", 5)}[version]  # version 2 is a new key


@lru_cache(maxsize=128)
def status(account: str) -> str:
    return STATUS[account]  # the answer for "ada" can change


class TtlCache:
    """Serve an answer for at most ttl seconds: bounded staleness, chosen on purpose."""

    def __init__(self, load, ttl, clock):
        self.load, self.ttl, self.clock, self.entries = load, ttl, clock, {}

    def get(self, key):
        hit = self.entries.get(key)
        if hit and self.clock() - hit[1] < self.ttl:
            return hit[0]
        value = self.load(key)
        self.entries[key] = (value, self.clock())
        return value


def test_an_immutable_answer_can_be_cached_forever():
    policy_by_version.cache_clear()
    LOADS.clear()
    assert policy_by_version(1) == policy_by_version(1) == ("retries", 3)
    assert LOADS == [1]


def test_a_changing_answer_goes_stale_behind_the_same_key():
    status.cache_clear()
    assert status("ada") == "active"
    STATUS["ada"] = "suspended"
    assert status("ada") == "active"  # wrong until someone invalidates it
    STATUS["ada"] = "active"


def test_a_ttl_makes_staleness_bounded_and_explicit():
    now = [0.0]
    accounts = {"ada": "active"}
    cache = TtlCache(accounts.get, ttl=5.0, clock=lambda: now[0])
    assert cache.get("ada") == "active"
    accounts["ada"] = "suspended"
    now[0] = 4.9
    assert cache.get("ada") == "active"  # at most 5 seconds old, by design
    now[0] = 5.0
    assert cache.get("ada") == "suspended"`,
      explanation:
        "Executable with pytest. policy_by_version is loaded once and is right forever. status is wrong the moment the account changes. TtlCache makes staleness explicit: at 4.9 seconds it may serve the old answer, by design, and at 5.0 it must reload. The clock is passed in, so the test is exact.",
    },
    {
      type: "text",
      content:
        "2. A versioned key doesn't freeze the value. lru_cache returns the same object to every caller. If that object is a dict or a list, any caller can change it, and the change is now in the cache for everyone. Return values nobody can change instead. A frozen dataclass rejects attribute assignment, but frozen is only skin-deep: a list inside it can still be appended to, so convert lists to tuples (and dicts to frozen types or mappingproxy views) when you build it. Carved in Stone covers frozen dataclasses in depth. Copying on every read also works, at the cost of a copy per call.",
    },
    {
      type: "code",
      language: "python",
      code: `"""A versioned key doesn't stop a caller from changing the cached object."""

from dataclasses import FrozenInstanceError, dataclass
from functools import lru_cache

import pytest


@lru_cache(maxsize=None)
def mutable_policy(version: int) -> dict:
    return {"max_retries": 3, "regions": ["north", "south"]}


@dataclass(frozen=True)
class Policy:
    version: int
    max_retries: int
    regions: tuple[str, ...]  # a tuple, not a list: frozen is only skin-deep


@lru_cache(maxsize=None)
def frozen_policy(version: int) -> Policy:
    raw = {"max_retries": 3, "regions": ["north", "south"]}
    return Policy(version, raw["max_retries"], tuple(raw["regions"]))


def test_a_caller_can_corrupt_a_cached_dict_for_everyone():
    mutable_policy.cache_clear()
    first = mutable_policy(1)
    first["max_retries"] = 0  # "just for this request"
    first["regions"].append("west")
    assert mutable_policy(1) == {
        "max_retries": 0,
        "regions": ["north", "south", "west"],
    }


def test_a_frozen_value_cannot_be_changed_by_any_caller():
    frozen_policy.cache_clear()
    policy = frozen_policy(1)
    with pytest.raises(FrozenInstanceError):
        policy.max_retries = 0
    with pytest.raises(AttributeError):
        policy.regions.append("west")  # a tuple has no append
    assert frozen_policy(1) is policy and policy.regions == ("north", "south")`,
      explanation:
        "The first test is the mission's bug: one caller's 'local' change, and an append to a nested list, both land in the shared cached dict. The second returns a frozen Policy with a tuple of regions: assignment raises FrozenInstanceError, and a tuple has no append.",
    },
    {
      type: "text",
      content:
        "3. Which version is current? Caching by version moves the question rather than removing it: something still has to say that version 3 is current now. Keep two lookups. The current version is small, cheap and changes, so read it every time or cache it only briefly. The policy for a version is large or slow and never changes, so cache it for as long as memory allows. A publish takes effect on the next lookup, and rolling back to an older version finds it still cached. Memory is the next limit. lru_cache(maxsize=N) keeps the N most recently used entries and evicts the least recently used; maxsize=None never evicts, which is a memory leak for keys that keep changing. cache_info() reports hits, misses and size. And the cache lives in one process: four workers have four caches, warmed and cleared independently, and invalidating one does nothing to the others.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Look up the current version every time; cache what each version names for good."""

from functools import lru_cache

CURRENT = {"retry-policy": 1}
VERSION_LOOKUPS, POLICY_LOADS = [], []


def current_version(name: str) -> int:
    VERSION_LOOKUPS.append(name)  # small and fast, but it can change: not cached here
    return CURRENT[name]


@lru_cache(maxsize=2)
def policy(name: str, version: int) -> tuple:
    POLICY_LOADS.append((name, version))  # large or slow, and never changes
    return (name, version, 3 + version)


def get(name: str) -> tuple:
    return policy(name, current_version(name))


def test_a_new_version_is_picked_up_on_the_next_lookup():
    policy.cache_clear()
    VERSION_LOOKUPS.clear()
    POLICY_LOADS.clear()
    assert get("retry-policy") == get("retry-policy") == ("retry-policy", 1, 4)
    CURRENT["retry-policy"] = 2  # published
    assert get("retry-policy") == ("retry-policy", 2, 5)
    assert POLICY_LOADS == [("retry-policy", 1), ("retry-policy", 2)]
    assert len(VERSION_LOOKUPS) == 3  # the cheap lookup runs every time
    CURRENT["retry-policy"] = 1


def test_maxsize_evicts_the_least_recently_used_entry():
    policy.cache_clear()
    POLICY_LOADS.clear()
    policy("a", 1)
    policy("b", 1)
    policy("a", 1)  # touch a: b is now the oldest
    policy("c", 1)  # evicts b
    policy("b", 1)  # loaded again
    assert POLICY_LOADS == [("a", 1), ("b", 1), ("c", 1), ("b", 1)]
    info = policy.cache_info()
    assert (info.hits, info.misses, info.currsize) == (1, 4, 2)


def test_each_process_has_its_own_cache():
    # Two workers are two copies of the function and its cache. Clearing one,
    # or warming one, does nothing to the other.
    def make_worker():
        @lru_cache(maxsize=8)
        def lookup(key):
            return CURRENT[key]

        return lookup

    worker_1, worker_2 = make_worker(), make_worker()
    assert worker_1("retry-policy") == 1
    CURRENT["retry-policy"] = 2
    assert worker_2("retry-policy") == 2  # a cold cache sees the new value
    assert worker_1("retry-policy") == 1  # the warm one doesn't
    CURRENT["retry-policy"] = 1`,
      explanation:
        "get reads the current version on every call and caches only the policy. With maxsize=2, touching a makes b the least recently used, so c evicts b. The last test builds two caches to stand in for two processes: the warm one keeps serving the old value after the cold one sees the new one.",
    },
    {
      type: "text",
      content:
        "4. Caching async work. Decorating an async def with lru_cache caches the coroutine object, not its result. The first await runs it; the second await of the same cached coroutine raises RuntimeError. What async code usually wants is single flight: when five tasks miss the same key at once, one fetch runs and all five await it. Store the in-flight Task per key, keep successful results, and remove the Task when it finishes either way, so a failure is not cached and the next caller tries again. Across processes the same herd needs a shared lock or a shared cache; The Stampede at Cache Creek, later on the trail, covers that version of the problem.",
    },
    {
      type: "code",
      language: "python",
      code: `"""lru_cache on an async function caches the coroutine, not the answer."""

import asyncio
from functools import lru_cache

import pytest

FETCHES = []


@lru_cache(maxsize=None)
async def broken(name):
    return name.upper()


async def fetch(name):
    FETCHES.append(name)
    await asyncio.sleep(0)  # a real fetch would wait on the network here
    if name == "bad":
        raise ConnectionError(name)
    return name.upper()


class SingleFlight:
    """Concurrent misses for one key share one fetch; failures aren't cached."""

    def __init__(self, fetch):
        self.fetch, self.done, self.in_flight = fetch, {}, {}

    async def get(self, key):
        if key in self.done:
            return self.done[key]
        task = self.in_flight.get(key)
        if task is None:
            task = asyncio.ensure_future(self.fetch(key))
            self.in_flight[key] = task
            try:
                self.done[key] = await task
            finally:
                del self.in_flight[
                    key
                ]  # success or failure, the next caller starts fresh
            return self.done[key]
        return await task


def test_awaiting_a_cached_coroutine_twice_fails():
    async def main():
        assert await broken("a") == "A"
        with pytest.raises(
            RuntimeError, match="cannot reuse already awaited coroutine"
        ):
            await broken("a")

    asyncio.run(main())


def test_concurrent_misses_share_one_fetch():
    FETCHES.clear()
    cache = SingleFlight(fetch)

    async def main():
        return await asyncio.gather(*(cache.get("ada") for _ in range(5)))

    assert asyncio.run(main()) == ["ADA"] * 5
    assert FETCHES == ["ada"]


def test_a_failed_fetch_is_not_cached():
    FETCHES.clear()
    cache = SingleFlight(fetch)

    async def main():
        for _ in range(2):
            with pytest.raises(ConnectionError):
                await cache.get("bad")

    asyncio.run(main())
    assert FETCHES == ["bad", "bad"]  # tried again, not served a cached failure`,
      explanation:
        "SingleFlight is the in-process pattern: five concurrent gets share one fetch. The finally block is what stops a failed fetch from being remembered: the second attempt calls fetch again instead of receiving the cached exception.",
    },
    {
      type: "text",
      content:
        "5. Caches outlive tests. A module-level lru_cache is global state. A test that fills it leaves answers behind for the next test, so tests pass or fail depending on their order. Clear the cache in a fixture, before and after each test, with cache_clear(); and change the data a test depends on with monkeypatch, which puts it back afterwards. Better still, let the code under test receive its cache, as PolicyCache in the lab does, so each test builds a fresh one.",
    },
    {
      type: "code",
      language: "python",
      code: `"""A module-level cache outlives a test unless a fixture clears it."""

from functools import lru_cache

import pytest

SOURCE = {"retry-policy": 3}


@lru_cache(maxsize=None)
def max_retries(name):
    return SOURCE[name]


@pytest.fixture(autouse=True)
def fresh_cache():
    max_retries.cache_clear()  # before: no answers left over from an earlier test
    yield
    max_retries.cache_clear()  # after: leave nothing for the next one


def test_reads_the_default():
    assert max_retries("retry-policy") == 3


def test_sees_its_own_data(monkeypatch):
    monkeypatch.setitem(SOURCE, "retry-policy", 7)
    assert (
        max_retries("retry-policy") == 7
    )  # would be 3 if the first test's entry survived`,
      explanation:
        "Without the autouse fixture, the second test reads 3, the value the first test cached. With it, each test starts empty and leaves nothing behind.",
    },
    {
      type: "text",
      content:
        "20-MINUTE LAB: Yesterday's Orders, a graded challenge in the Proving Grounds. Implement freeze_policy, which validates a raw dict and returns a frozen Policy; PolicyCache, which reuses the current-version answer for less than version_ttl seconds of an injected clock and caches frozen policies by (name, version) with least-recently-used eviction and invalidate(name); and AsyncPolicyLoader, which shares one in-flight fetch per key and caches no failures. Hidden tests cover eviction order, invalidation, concurrent async callers, failures, and 80 random workloads checked against a model. Standard library only.",
    },
    {
      type: "text",
      content:
        "6. Debrief. Cache an answer when its key names something that can't change, when bounded staleness is acceptable and stated, or when invalidation is reliable. Return frozen values, because a versioned key protects the lookup, not the object. Look up the current version separately and briefly. Size the cache, remember that each process has its own, never put lru_cache on an async function, share in-flight async loads without caching failures, and clear module-level caches between tests.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Is functools.lru_cache safe on get_policy(version)? The key is fine if a version's contents never change. Two things can still go wrong. The cache returns one shared object, so if it is a dict, any caller's change corrupts it for everyone: return a frozen dataclass with tuples inside. And something must find the current version, which changes, so look that up every time or cache it briefly. Also set maxsize, remember the cache is per process, and clear it between tests.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A cache key says when an answer is still true. A frozen value makes sure it stays the answer that was cached.",
    },
  ],
  simulationId: "sim-yesterdays-orders",
  quizId: "quiz-yesterdays-orders",
  tags: ["caching", "lru-cache", "dataclasses", "asyncio", "testing"],
  published: true,
  version: 1,
});
