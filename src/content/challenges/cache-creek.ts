import { CodingChallengeSchema } from "../../schemas";

export const cacheCreekChallenge = CodingChallengeSchema.parse({
  id: "challenge-cache-creek",
  title: "The Proving Grounds: The Stampede at Cache Creek",
  description: "Build an async cache that coalesces concurrent misses, expires values with an injected clock and jitter, and caps concurrent upstream fetches.",
  difficulty: "advanced",
  language: "python",
  pythonVersion: "3.12",
  starterCode: "import asyncio\nimport random\n\n\nclass AsyncCache:\n    def __init__(\n        self, clock, ttl: float, jitter: float = 0.0, rng=random.random, max_fetches: int = 4\n    ):\n        self.clock = clock  # call it for the current time in seconds\n        self.ttl = ttl\n        self.jitter = jitter\n        self.rng = rng  # call it for a float in [0, 1)\n        self.max_fetches = max_fetches\n        self.values = {}  # key -> (value, expires_at)\n        self.inflight = {}  # key -> the shared fetch task\n\n    async def get(self, key, fetcher):\n        \"\"\"Return the value for key, calling `await fetcher()` only when needed.\n\n        - A stored value is fresh while clock() < expires_at, where\n          expires_at = (time it was stored) + ttl + jitter * rng(),\n          with rng() called once per stored value.\n        - Concurrent misses for one key share a single fetch.\n        - If the fetch fails, every waiting caller gets the exception, nothing\n          is stored, and the next get() fetches again.\n        - Cancelling one caller must not cancel the fetch the others share.\n        - At most max_fetches fetches run at once, across all keys.\n        - When a fetch finishes, its key leaves self.inflight.\n        \"\"\"\n        pass\n",
  instructions: "Implement AsyncCache.get(key, fetcher). Concurrent misses for one key share a single await fetcher() call. A stored value is fresh while clock() < expires_at, where expires_at is the time it was stored plus ttl plus jitter * rng(), with rng() called once per stored value; at exactly expires_at it has expired. If a fetch fails, every caller waiting on it gets the exception, nothing is stored, and the next get() fetches again. Cancelling one caller must not cancel the fetch the others are waiting on. No more than max_fetches fetches may run at once across all keys, and callers for a key that is queued for a slot still share one fetch. When a fetch finishes, successfully or not, its key leaves self.inflight. Take the time only from self.clock and randomness only from self.rng. Do not change the public method signatures.",
  expectedFunction: "AsyncCache.get",
  timeLimitSeconds: 10,
  memoryLimitMb: 128,
  tests: [
    { id: "coalesce", name: "100 requests, one fetch", description: "100 concurrent requests for one key make exactly one fetch, the value is cached, and the key leaves self.inflight.", visibility: "public", testId: "cache_creek_coalesce_100", points: 15 },
    { id: "distinct", name: "Different keys in parallel", description: "Three different keys fetch at the same time.", visibility: "public", testId: "cache_creek_distinct_keys_concurrent", points: 10 },
    { id: "failure", name: "Failures are not cached", description: "Five waiters share one failed fetch and all see the error; nothing is cached and the next get() fetches again.", visibility: "public", testId: "cache_creek_failure_not_cached", points: 15 },
    { id: "cancel", name: "One caller cancelled", description: "Cancelling one caller does not cancel the shared fetch; the other caller gets the value and it is cached.", visibility: "public", testId: "cache_creek_cancel_one_caller", points: 15 },
    { id: "ttl", name: "TTL with jitter", description: "With ttl 10 and jitter 5, rng 0.5 keeps a value until exactly 12.5 s and rng 0.0 until exactly 10 s.", visibility: "public", testId: "cache_creek_ttl_with_jitter", points: 20 },
    { id: "cap", name: "Upstream cap", description: "Ten cold keys with max_fetches 3 never run more than three fetches at once, queued keys still coalesce, and a failed fetch frees its slot.", visibility: "hidden", testId: "cache_creek_upstream_cap", points: 25 },
  ],
  tags: ["caching", "request-coalescing", "asyncio", "concurrency-limits", "ttl"],
});
