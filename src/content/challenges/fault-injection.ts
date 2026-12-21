import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Controlled Demolition: Fault Injection (issue 325): degrade on a scripted cache failure. */
export const faultInjectionChallenge = CodingChallengeSchema.parse({
  "id": "challenge-fault-injection",
  "title": "Controlled Demolition: Survive a Cache Outage",
  "description": "Put a read-through cache in front of the database, bound every cache call, keep serving from the database when the cache fails, and recover when it returns.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import asyncio\nfrom typing import Any\n\nHANG = \"hang\"  # a scripted fault: the call never returns\n\n\nclass Faults:\n    \"\"\"Deterministic fault injection for one fake dependency (provided).\n\n    script(*outcomes) makes the next calls fail exactly as listed: an\n    exception instance is raised, HANG never returns. outage(outcome)\n    fails every call until heal(). Calls with no fault behave normally.\n    \"\"\"\n\n    def __init__(self) -> None:\n        self._queue: list[Any] = []\n        self._outage: Any = None\n\n    def script(self, *outcomes: Any) -> None:\n        self._queue.extend(outcomes)\n\n    def outage(self, outcome: Any) -> None:\n        self._outage = outcome\n\n    def heal(self) -> None:\n        self._queue.clear()\n        self._outage = None\n\n    async def apply(self) -> None:\n        outcome = self._queue.pop(0) if self._queue else self._outage\n        if outcome == HANG:\n            await asyncio.Event().wait()\n        elif isinstance(outcome, BaseException):\n            raise outcome\n\n\nclass FakeCache:\n    \"\"\"An in-memory stand-in for Redis (provided).\"\"\"\n\n    def __init__(self) -> None:\n        self.faults = Faults()\n        self.data: dict[str, Any] = {}\n\n    async def get(self, key: str) -> Any:\n        await self.faults.apply()\n        return self.data.get(key)\n\n    async def set(self, key: str, value: Any) -> None:\n        await self.faults.apply()\n        self.data[key] = value\n\n\nclass FakeDatabase:\n    \"\"\"An in-memory stand-in for PostgreSQL, the source of truth (provided).\"\"\"\n\n    def __init__(self, rows: dict[int, dict]) -> None:\n        self.faults = Faults()\n        self.rows = rows\n        self.reads = 0\n\n    async def load(self, user_id: int) -> dict:\n        await self.faults.apply()\n        self.reads += 1\n        return self.rows[user_id]\n\n\nclass ProfileReader:\n    \"\"\"Read-through cache in front of the database, degrading when the cache fails.\"\"\"\n\n    def __init__(self, cache: FakeCache, db: FakeDatabase, *, cache_timeout: float = 0.05) -> None:\n        \"\"\"Keep the dependencies and the timeout, and set self.degraded = 0.\"\"\"\n        pass\n\n    async def get(self, user_id: int) -> dict:\n        \"\"\"Return the profile for user_id.\n\n        - Ask the cache first (key f\"profile:{user_id}\"), waiting at most\n          cache_timeout. A hit is returned without touching the database.\n        - On a miss, load from the database, then store the profile in the\n          cache (also within cache_timeout).\n        - If any cache call raises ConnectionError or times out, add 1 to\n          self.degraded and carry on without the cache: the request still\n          succeeds from the database.\n        - Every other exception (from the cache or the database) and\n          cancellation reach the caller unchanged. Never invent a profile.\n        \"\"\"\n        pass\n",
  "instructions": "FakeCache and FakeDatabase are provided; tests break them deterministically through their faults (script() for the next calls, outage() until heal(), HANG for a call that never returns). Implement ProfileReader(cache, db, *, cache_timeout). get(user_id) asks the cache first under the key f\"profile:{user_id}\", waiting at most cache_timeout; a hit is returned without touching the database. On a miss it loads the profile from the database and stores it in the cache, also within cache_timeout. If any cache call raises ConnectionError or times out, add 1 to self.degraded and carry on without the cache: the request still succeeds from the database. Every other exception, from the cache or the database, and cancellation reach the caller unchanged; never invent a profile. Do not change the provided classes or the signatures.",
  "expectedFunction": "ProfileReader",
  "hints": [
    "Wrap each cache call in async with asyncio.timeout(self.cache_timeout).",
    "Catch only (ConnectionError, TimeoutError) around cache calls; let database errors through.",
    "If the cache read failed, you can skip the cache write for that request."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "baseline",
      "name": "Baseline: read-through",
      "description": "The first read loads from the database and fills the cache; the second is a cache hit.",
      "visibility": "public",
      "testId": "fi_baseline_read_through",
      "points": 15
    },
    {
      "id": "outage",
      "name": "Cache outage degrades",
      "description": "With the cache refusing connections, every read succeeds from the database and is counted as degraded.",
      "visibility": "public",
      "testId": "fi_cache_outage_degrades",
      "points": 20
    },
    {
      "id": "hang",
      "name": "A hanging cache is bounded",
      "description": "A cache call that never returns costs at most the cache timeout.",
      "visibility": "public",
      "testId": "fi_hanging_cache_is_bounded",
      "points": 20
    },
    {
      "id": "write",
      "name": "Failed cache writes are ignored",
      "description": "A failure while storing in the cache doesn't fail the request.",
      "visibility": "public",
      "testId": "fi_cache_write_failure_ignored",
      "points": 10
    },
    {
      "id": "recover",
      "name": "Recovery",
      "description": "After the outage heals, the cache refills and reads become hits again.",
      "visibility": "public",
      "testId": "fi_recovers_after_outage",
      "points": 20
    },
    {
      "id": "errors",
      "name": "Real errors propagate",
      "description": "Database failures, cache bugs, unknown users and cancellation reach the caller; nothing is invented.",
      "visibility": "hidden",
      "testId": "fi_real_errors_propagate",
      "points": 15
    }
  ],
  "tags": [
    "fault-injection",
    "caching",
    "graceful-degradation",
    "testing",
    "asyncio"
  ]
});
