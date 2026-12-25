import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Wait for the Signal: Coordinating Tasks with asyncio.Condition (issue 334). */
export const waitForTheSignalChallenge = CodingChallengeSchema.parse({
  "id": "challenge-wait-for-the-signal",
  "title": "Wait for the Signal: A Health Board on asyncio.Condition",
  "description": "Track replica health by identity, wake waiters when it changes, and wait for a quorum or a named replica with a bound.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Wait for the Signal: a replica health board on asyncio.Condition (issue 334).\"\"\"\nimport asyncio\n\n\nclass HealthBoard:\n    def __init__(self) -> None:\n        lock = asyncio.Lock()\n        self.changed = asyncio.Condition(lock)   # health changed: wakes waiters\n        self.checked = asyncio.Condition(lock)   # a waiter checked its predicate: wakes observers\n        self.checks = 0\n        self.waiting = 0\n        # TODO: track healthy replicas by name.\n\n    @property\n    def healthy(self) -> frozenset[str]:\n        raise NotImplementedError\n\n    async def mark_healthy(self, name: str) -> None:\n        raise NotImplementedError\n\n    async def mark_unhealthy(self, name: str) -> None:\n        raise NotImplementedError\n\n    async def wait_for_quorum(self, needed: int, timeout: float) -> frozenset[str]:\n        raise NotImplementedError\n\n    async def wait_until_healthy(self, name: str, timeout: float) -> frozenset[str]:\n        raise NotImplementedError\n",
  "instructions": "Complete HealthBoard. Keep the two conditions the starter creates on one lock: changed wakes waiters when health changes, and checked lets observers (the tests) follow waiters without sleeping. Track healthy replicas by name, so a second report from the same replica changes nothing; healthy returns a frozenset copy. mark_healthy(name) and mark_unhealthy(name) take a non-empty str (ValueError otherwise); mark_healthy notifies every waiter on changed when the set changes. wait_for_quorum(needed, timeout) waits until at least needed replicas are healthy (needed is an int of at least 1, bool excluded) and wait_until_healthy(name, timeout) until that replica is; both return a frozenset snapshot of the healthy set, raise TimeoutError after timeout seconds (ValueError if negative), and validate before waiting. Every time a waiter evaluates its predicate, with the lock held, increment checks and notify checked. waiting counts tasks inside a wait, and must be correct after a timeout or a cancellation.",
  "expectedFunction": "HealthBoard",
  "hints": [
    "condition.wait_for(predicate) re-checks after every wakeup; a wakeup alone means nothing.",
    "Wrap the predicate: count the check and notify checked, then return the real answer.",
    "Decrement waiting in a finally block. Condition.wait reacquires the lock even when cancelled, so the finally runs with the lock held."
  ],
  "timeLimitSeconds": 15,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "identity",
      "name": "Identity, not reports",
      "description": "A replica reporting twice counts once.",
      "visibility": "public",
      "testId": "ws_identity",
      "points": 10
    },
    {
      "id": "satisfied",
      "name": "Already satisfied",
      "description": "A wait whose predicate already holds returns after one check.",
      "visibility": "public",
      "testId": "ws_initially_satisfied",
      "points": 10
    },
    {
      "id": "unsatisfied",
      "name": "Wakeups that change nothing",
      "description": "Woken waiters re-check and wait again until their predicate holds.",
      "visibility": "public",
      "testId": "ws_unsatisfying_notification",
      "points": 15
    },
    {
      "id": "multiple",
      "name": "Many waiters",
      "description": "Waiters with different predicates proceed exactly when theirs hold.",
      "visibility": "hidden",
      "testId": "ws_multiple_waiters",
      "points": 15
    },
    {
      "id": "unhealthy",
      "name": "Losing health",
      "description": "Removed replicas stop counting, and waiters wait for the right one.",
      "visibility": "hidden",
      "testId": "ws_unhealthy",
      "points": 10
    },
    {
      "id": "timeout",
      "name": "Bounded waiting",
      "description": "A wait raises TimeoutError and leaves the board consistent.",
      "visibility": "hidden",
      "testId": "ws_timeout",
      "points": 10
    },
    {
      "id": "cancel",
      "name": "Cancellation",
      "description": "A cancelled waiter releases the lock and leaves the count right.",
      "visibility": "hidden",
      "testId": "ws_cancellation",
      "points": 10
    },
    {
      "id": "snapshot",
      "name": "Snapshots",
      "description": "Returned sets are snapshots: health can change after a wait returns.",
      "visibility": "hidden",
      "testId": "ws_snapshot",
      "points": 10
    },
    {
      "id": "validation",
      "name": "Arguments",
      "description": "Bad thresholds, timeouts and names are refused before anything changes.",
      "visibility": "hidden",
      "testId": "ws_validation",
      "points": 10
    }
  ],
  "tags": [
    "asyncio",
    "condition-variables",
    "synchronization",
    "cancellation",
    "python"
  ]
});
