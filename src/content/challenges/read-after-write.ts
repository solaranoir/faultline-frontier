import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Word Travels Slow: Read-After-Write Consistency (issue 325): read-your-writes on a lagging replica. */
export const readAfterWriteChallenge = CodingChallengeSchema.parse({
  "id": "challenge-read-after-write",
  "title": "Word Travels Slow: Read Your Own Writes",
  "description": "Give one session read-your-writes on a primary and a lagging replica, keep everyone else on the replica, and write a bounded polling helper for eventual visibility.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import asyncio\nfrom collections.abc import Awaitable, Callable\nfrom typing import Any\n\n\nclass Store:\n    \"\"\"One copy of the data: key -> (value, version). Counts its reads.\"\"\"\n\n    def __init__(self) -> None:\n        self.data: dict[str, tuple[Any, int]] = {}\n        self.reads = 0\n\n    def get(self, key: str) -> tuple[Any, int]:\n        self.reads += 1\n        return self.data.get(key, (None, 0))\n\n\nclass ReplicatedDatabase:\n    \"\"\"A primary and one replica (provided; don't change it).\n\n    Writes commit on the primary. The replica only receives them when\n    catch_up() is called, so tests decide exactly how far it lags.\n    \"\"\"\n\n    def __init__(self) -> None:\n        self.primary = Store()\n        self.replica = Store()\n        self._pending: list[tuple[str, Any, int]] = []\n\n    def write(self, key: str, value: Any) -> int:\n        version = self.primary.data.get(key, (None, 0))[1] + 1\n        self.primary.data[key] = (value, version)\n        self._pending.append((key, value, version))\n        return version\n\n    def catch_up(self) -> None:\n        for key, value, version in self._pending:\n            self.replica.data[key] = (value, version)\n        self._pending.clear()\n\n\nclass Session:\n    \"\"\"One user's session, promising read-your-writes.\"\"\"\n\n    def __init__(self, db: ReplicatedDatabase) -> None:\n        \"\"\"Keep db, and remember the newest version this session wrote per key.\"\"\"\n        pass\n\n    def write(self, key: str, value: Any) -> int:\n        \"\"\"Write through db, remember the version, and return it.\"\"\"\n        pass\n\n    def read(self, key: str) -> Any:\n        \"\"\"Return the value of key that this session is allowed to see.\n\n        Read the replica when it already has the version this session last\n        wrote for key, or when this session never wrote key. Otherwise read\n        the primary. Reads that don't need the primary must not use it.\n        \"\"\"\n        pass\n\n\nasync def eventually(\n    check: Callable[[], Awaitable[bool]],\n    *,\n    timeout: float = 1.0,\n    interval: float = 0.01,\n) -> None:\n    \"\"\"Poll check() until it returns True, for at most `timeout` seconds.\n\n    Check once straight away, then wait `interval` between checks. Return\n    as soon as check() is True; raise TimeoutError if it never is. Raise\n    ValueError if timeout or interval is not greater than 0.\n    \"\"\"\n    pass\n",
  "instructions": "ReplicatedDatabase is provided: writes commit on the primary, and the replica only receives them when catch_up() is called. Implement Session(db). write(key, value) writes through db, remembers the version it returned for that key, and returns it. read(key) returns the value the session may see: read the replica when it already has the version this session last wrote for that key, or when this session never wrote the key; otherwise read the primary. Reads that don't need the primary must not use it. Then implement the async helper eventually(check, *, timeout, interval): check once straight away, then every interval seconds, return as soon as check() is True, and raise TimeoutError if it never is within timeout. Raise ValueError if timeout or interval is not greater than 0. Do not change the provided classes or the signatures.",
  "expectedFunction": "Session",
  "hints": [
    "Keep a dict of key -> the newest version this session wrote.",
    "db.replica.data.get(key, (None, 0))[1] is the version the replica has.",
    "asyncio.timeout(timeout) around a while loop bounds the polling."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "versions",
      "name": "Writes return versions",
      "description": "Each write returns the next version for its key and commits on the primary.",
      "visibility": "public",
      "testId": "raw_write_returns_versions",
      "points": 10
    },
    {
      "id": "own",
      "name": "Your own write, immediately",
      "description": "While the replica lags, the writing session reads its new value at once, with no polling.",
      "visibility": "public",
      "testId": "raw_reads_own_write_immediately",
      "points": 25
    },
    {
      "id": "others",
      "name": "Everyone else stays on the replica",
      "description": "Another session may see the old value, and reads that don't need the primary never use it.",
      "visibility": "public",
      "testId": "raw_other_sessions_stay_on_replica",
      "points": 20
    },
    {
      "id": "caught-up",
      "name": "Back to the replica",
      "description": "Once the replica has the write, the session reads the replica; a newer write sends it back to the primary.",
      "visibility": "public",
      "testId": "raw_caught_up_reads_use_replica",
      "points": 15
    },
    {
      "id": "eventually",
      "name": "Eventually, promptly",
      "description": "eventually() stops on the first check that sees the value, well before its timeout.",
      "visibility": "public",
      "testId": "raw_eventually_returns_when_visible",
      "points": 15
    },
    {
      "id": "bounded",
      "name": "Polling is bounded",
      "description": "eventually() raises TimeoutError when the value never appears, checks more than once, and rejects a timeout or interval of 0.",
      "visibility": "hidden",
      "testId": "raw_eventually_times_out",
      "points": 15
    }
  ],
  "tags": [
    "consistency",
    "replication",
    "read-your-writes",
    "polling",
    "pytest"
  ]
});
