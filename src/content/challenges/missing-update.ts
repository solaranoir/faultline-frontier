import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Late Dispatch: Replication Lag and Read Consistency (issue 334): stage 2 of the replicated store. */
export const missingUpdateChallenge = CodingChallengeSchema.parse({
  "id": "challenge-missing-update",
  "title": "Deliver the Missing Update: Stage 2 of the Replicated Store",
  "description": "Replicate through a deterministic scheduler, apply entries strictly in log order, and read behind a version barrier with a bounded wait.",
  "difficulty": "advanced",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Deliver the Missing Update: stage 2 of the replicated store (issue 334).\n\nSimulator assumptions: one primary commits writes in LSN order and is never behind;\neach replica receives every entry exactly once, after the delay the test chooses,\npossibly out of order; nothing is lost and nothing fails. Time moves only through\nthe supplied Scheduler. This models replication lag; it is not a database.\n\"\"\"\nimport heapq\nfrom collections.abc import Callable\n\n\nclass StaleReadError(Exception):\n    \"\"\"The replica did not reach the required LSN within the wait budget.\"\"\"\n\n\nclass Scheduler:\n    \"\"\"Supplied: a deterministic clock with a queue of timed actions. Don't change it.\"\"\"\n\n    def __init__(self) -> None:\n        self.now = 0.0\n        self._queue: list[tuple[float, int, Callable[[], None]]] = []\n        self._seq = 0\n\n    def call_at(self, when: float, action: Callable[[], None]) -> None:\n        if when < self.now:\n            raise ValueError(\"cannot schedule in the past\")\n        heapq.heappush(self._queue, (when, self._seq, action))\n        self._seq += 1\n\n    def next_event(self) -> float | None:\n        return self._queue[0][0] if self._queue else None\n\n    def run_until(self, when: float) -> None:\n        \"\"\"Run every action due at or before `when`, in time order, then set now = when.\"\"\"\n        while self._queue and self._queue[0][0] <= when:\n            at, _, action = heapq.heappop(self._queue)\n            self.now = at\n            action()\n        self.now = max(self.now, when)\n\n\nclass LaggingStore:\n    def __init__(self, scheduler: Scheduler, replica_names: list[str],\n                 delay: Callable[[str, int], float]) -> None:\n        # TODO: one primary and one independent copy per replica name.\n        raise NotImplementedError\n\n    def write(self, key: str, value: str) -> int:\n        # TODO: commit on the primary, schedule delivery to every replica, return the LSN.\n        raise NotImplementedError\n\n    def applied(self, name: str) -> int:\n        raise NotImplementedError\n\n    def primary_value(self, key: str) -> str | None:\n        raise NotImplementedError\n\n    def replica_value(self, name: str, key: str) -> str | None:\n        raise NotImplementedError\n\n    def read(self, name: str, key: str, min_lsn: int = 0, timeout: float = 0.0) -> str | None:\n        # TODO: a version barrier with bounded waiting. Never return data from behind min_lsn.\n        raise NotImplementedError\n",
  "instructions": "Implement LaggingStore(scheduler, replica_names, delay) using the supplied Scheduler, which you must not change. Names must be non-empty and unique (ValueError). write(key, value) commits on the primary at once, numbers the write with the next LSN (1, 2, ...), schedules its delivery to every replica at scheduler.now + delay(name, lsn), and returns the LSN; if any delay is negative, raise ValueError and commit nothing. Each replica applies entries strictly in LSN order, holding back any that arrive early. applied(name) is the replica's highest applied LSN; primary_value(key) and replica_value(name, key) read without waiting. read(name, key, min_lsn=0, timeout=0.0) returns the replica's value once applied(name) >= min_lsn, advancing the scheduler event by event, never past scheduler.now + timeout (an event due exactly at the deadline counts). If the replica can't get there in time, advance to the deadline and raise StaleReadError: never return data from behind min_lsn. Raise ValueError for an unknown replica, a min_lsn that isn't an int between 0 and the primary's LSN, or a negative timeout, without moving time.",
  "expectedFunction": "LaggingStore",
  "hints": [
    "Keep a per-replica buffer keyed by LSN, and apply while applied + 1 is in it.",
    "To wait, look at scheduler.next_event(): if it's after the deadline, run to the deadline and give up; otherwise run to it and check again.",
    "Check the delays before committing, so a refused write leaves no trace."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "stale",
      "name": "Stale, then applied",
      "description": "A replica serves the old value until the update's delivery time.",
      "visibility": "public",
      "testId": "me_stale_then_applied",
      "points": 10
    },
    {
      "id": "missing",
      "name": "Missing new value",
      "description": "A new key is absent from the replica until it arrives.",
      "visibility": "public",
      "testId": "me_missing_new_value",
      "points": 10
    },
    {
      "id": "order",
      "name": "Out-of-order delivery",
      "description": "A later entry that arrives early waits for the one before it.",
      "visibility": "public",
      "testId": "me_out_of_order",
      "points": 15
    },
    {
      "id": "independent",
      "name": "Independent replicas",
      "description": "Each replica has its own copy and its own position.",
      "visibility": "public",
      "testId": "me_replicas_are_independent",
      "points": 10
    },
    {
      "id": "barrier",
      "name": "Version barrier",
      "description": "A read waits only as long as the replica needs to reach min_lsn.",
      "visibility": "hidden",
      "testId": "me_barrier_waits_only_as_long_as_needed",
      "points": 15
    },
    {
      "id": "timeout",
      "name": "Bounded waiting",
      "description": "A read gives up exactly at its deadline and never returns stale data.",
      "visibility": "hidden",
      "testId": "me_barrier_timeout",
      "points": 15
    },
    {
      "id": "validation",
      "name": "Refused requests",
      "description": "Bad arguments are refused without moving time or committing.",
      "visibility": "hidden",
      "testId": "me_validation",
      "points": 10
    },
    {
      "id": "randomized",
      "name": "A hundred and fifty schedules",
      "description": "Random writes, delays and barrier reads checked against a model.",
      "visibility": "hidden",
      "testId": "me_randomized",
      "points": 15
    }
  ],
  "tags": [
    "replication-lag",
    "read-consistency",
    "version-barriers",
    "deterministic-simulation",
    "distributed-systems"
  ]
});
