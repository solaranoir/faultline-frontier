import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Yesterday's Orders: Version-Aware Caching (issue 330): frozen cached values, a short-lived current-version answer, LRU eviction and shared async loads. */
export const yesterdaysOrdersChallenge = CodingChallengeSchema.parse({
  "id": "challenge-yesterdays-orders",
  "title": "Yesterday's Orders: The Policy Desk",
  "description": "Cache policies by version so they can never be changed or served stale, and share one fetch between concurrent async callers.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import asyncio  # noqa: F401 (for AsyncPolicyLoader)\nfrom collections import OrderedDict  # noqa: F401 (an LRU in a few lines)\nfrom dataclasses import dataclass\n\n\n@dataclass(frozen=True)\nclass Policy:\n    name: str\n    version: int\n    max_retries: int\n    regions: tuple[str, ...]\n\n\ndef freeze_policy(raw: dict) -> Policy:\n    \"\"\"Build a Policy from a raw dict such as\n    {\"name\": \"retry\", \"version\": 2, \"max_retries\": 5, \"regions\": [\"north\", \"south\"]}.\n\n    regions becomes a tuple, so no caller can change a cached Policy. Raise\n    ValueError if name is not a str, version is not an int of at least 1,\n    max_retries is not an int of at least 0 (bool counts as neither), or\n    regions is not a list or tuple of strings. Changing raw afterwards must not\n    change the Policy.\n    \"\"\"\n    pass\n\n\nclass PolicyCache:\n    \"\"\"Serve the current Policy for a name.\n\n    fetch_current_version(name) -> int asks which version is current; that\n    answer is reused for less than version_ttl seconds by clock().\n    fetch_policy(name, version) -> raw dict loads a version, which never\n    changes: keep the frozen Policy by (name, version), evicting the least\n    recently used once more than maxsize are held.\n    \"\"\"\n\n    def __init__(\n        self, fetch_current_version, fetch_policy, clock, version_ttl: float, maxsize: int = 128\n    ):\n        pass\n\n    def get(self, name: str) -> Policy:\n        pass\n\n    def invalidate(self, name: str) -> None:\n        \"\"\"Forget the current version for name, so the next get asks again.\n        Cached policies stay: a version's contents never change.\"\"\"\n        pass\n\n\nclass AsyncPolicyLoader:\n    \"\"\"Async loading by (name, version). Concurrent misses for the same key\n    share one fetch; results are kept; a failed fetch is not kept, and every\n    caller waiting on it gets the exception.\"\"\"\n\n    def __init__(self, fetch):  # async fetch(name, version) -> raw dict\n        pass\n\n    async def get(self, name: str, version: int) -> Policy:\n        pass\n",
  "instructions": "Implement freeze_policy(raw), PolicyCache and AsyncPolicyLoader. freeze_policy builds a frozen Policy from a dict, turning regions into a tuple, and raises ValueError for a non-str name, a version that isn't an int of at least 1, max_retries that isn't an int of at least 0 (bool is neither), or regions that aren't a list or tuple of strings. PolicyCache(fetch_current_version, fetch_policy, clock, version_ttl, maxsize=128).get(name) asks fetch_current_version(name) at most once per version_ttl seconds of clock(), then returns the frozen Policy for (name, version), loading it with fetch_policy only on a miss and evicting the least recently used once more than maxsize are held. invalidate(name) forgets the current version for name but keeps cached policies. AsyncPolicyLoader(fetch).get(name, version) shares one in-flight fetch between concurrent callers of the same key, keeps successes, and keeps no failures: every waiter gets the exception, and the next call fetches again.",
  "expectedFunction": "PolicyCache",
  "hints": [
    "A version's contents never change, so (name, version) can be cached for as long as you like. Which version is current can change: that answer gets the short ttl.",
    "Build the tuple yourself: tuple(raw[\"regions\"]). frozen=True stops attribute assignment, not changes inside a list.",
    "OrderedDict.move_to_end on a hit and popitem(last=False) when over maxsize make an LRU.",
    "Store the Task, not the result, while a fetch is running, and remove it in a finally block so a failure isn't kept."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "freeze",
      "name": "Frozen policies",
      "description": "freeze_policy copies its input, makes regions a tuple, and the Policy can't be changed.",
      "visibility": "public",
      "testId": "pc_freeze_policy",
      "points": 12
    },
    {
      "id": "freeze-invalid",
      "name": "Invalid policies",
      "description": "Wrong types, booleans, negative retries and bad regions raise ValueError.",
      "visibility": "public",
      "testId": "pc_freeze_rejects_invalid",
      "points": 10
    },
    {
      "id": "version-ttl",
      "name": "Current version ttl",
      "description": "The current-version answer is reused for less than version_ttl, and asked again at version_ttl.",
      "visibility": "public",
      "testId": "pc_version_ttl",
      "points": 12
    },
    {
      "id": "by-version",
      "name": "Cached by version",
      "description": "A version is loaded once and served as the same object, including after a rollback; names are separate.",
      "visibility": "public",
      "testId": "pc_policies_cached_by_version",
      "points": 12
    },
    {
      "id": "lru",
      "name": "LRU eviction",
      "description": "With maxsize 2, the least recently used version is evicted and reloaded when needed.",
      "visibility": "hidden",
      "testId": "pc_lru_eviction",
      "points": 10
    },
    {
      "id": "invalidate",
      "name": "Invalidate",
      "description": "invalidate forgets the current version but keeps cached policies, and accepts unknown names.",
      "visibility": "hidden",
      "testId": "pc_invalidate",
      "points": 10
    },
    {
      "id": "single-flight",
      "name": "One fetch per key",
      "description": "Five concurrent callers of one key share one fetch; a different version gets its own.",
      "visibility": "hidden",
      "testId": "pc_async_single_flight",
      "points": 12
    },
    {
      "id": "async-failures",
      "name": "Failures aren't cached",
      "description": "Every waiter gets the failure, and the next call fetches again.",
      "visibility": "hidden",
      "testId": "pc_async_failures",
      "points": 10
    },
    {
      "id": "randomized",
      "name": "Random workloads",
      "description": "80 seeded workloads of publishes, clock steps and reads match a model of ttl and LRU.",
      "visibility": "hidden",
      "testId": "pc_randomized",
      "points": 12
    }
  ],
  "tags": [
    "caching",
    "lru-cache",
    "dataclasses",
    "asyncio",
    "testing"
  ]
});
