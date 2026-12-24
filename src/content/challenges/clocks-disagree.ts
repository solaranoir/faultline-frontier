import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for When Clocks Disagree: Wall, Monotonic and Logical Time (issue 337): Lamport and vector clocks, and a deadline that ignores wall-clock jumps. */
export const clocksDisagreeChallenge = CodingChallengeSchema.parse({
  "id": "challenge-clocks-disagree",
  "title": "When Clocks Disagree: Keep Three Kinds of Time",
  "description": "Order events with Lamport clocks, detect concurrency with vector clocks, and measure a deadline on the monotonic clock.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import time\nfrom collections.abc import Callable\n\n\nclass LamportClock:\n    \"\"\"One counter for one process. Every method returns the new time.\"\"\"\n\n    def __init__(self) -> None:\n        self.time = 0\n\n    def local(self) -> int:\n        \"\"\"A local event: add one.\"\"\"\n        pass\n\n    def send(self) -> int:\n        \"\"\"Sending is an event: add one; the message carries the result.\"\"\"\n        pass\n\n    def receive(self, message_time: int) -> int:\n        \"\"\"Set the time to max(own, message_time) + 1. Raise ValueError if\n        message_time is not an int of at least 1 (bool is not accepted).\"\"\"\n        pass\n\n\nclass VectorClock:\n    \"\"\"One counter per process name. Stamps are plain dicts of name -> count;\n    return a new dict every time, so changing a stamp never changes the clock.\"\"\"\n\n    def __init__(self, name: str) -> None:\n        self.name = name\n\n    def local(self) -> dict[str, int]:\n        pass\n\n    def send(self) -> dict[str, int]:\n        pass\n\n    def receive(self, stamp: dict[str, int]) -> dict[str, int]:\n        \"\"\"Take the element-wise maximum with stamp, then count the receipt.\"\"\"\n        pass\n\n\ndef compare(x: dict[str, int], y: dict[str, int]) -> str:\n    \"\"\"Return \"before\", \"after\", \"equal\" or \"concurrent\". A missing name counts as 0.\"\"\"\n    pass\n\n\nclass Deadline:\n    \"\"\"A local deadline measured on monotonic(); started_at_wall records wall()\n    at creation, for logs only. Moving the wall clock never changes expired().\"\"\"\n\n    def __init__(\n        self,\n        seconds: float,\n        monotonic: Callable[[], float] = time.monotonic,\n        wall: Callable[[], float] = time.time,\n    ) -> None:\n        pass\n\n    def remaining(self) -> float:\n        \"\"\"Seconds left, never below 0.0.\"\"\"\n        pass\n\n    def expired(self) -> bool:\n        \"\"\"True once at least `seconds` have passed on the monotonic clock.\"\"\"\n        pass\n",
  "instructions": "Implement LamportClock with local(), send() and receive(message_time), each returning the new time; receive sets max(own, message_time) + 1 and raises ValueError for anything but an int of at least 1 (bool included), changing nothing. Implement VectorClock(name) with local(), send() and receive(stamp), each returning a new dict copy; receive takes the element-wise maximum, then counts the receipt. compare(x, y) returns \"before\", \"after\", \"equal\" or \"concurrent\", treating a missing name as 0. Deadline(seconds, monotonic, wall) measures time on monotonic() only, records started_at_wall = wall() for logs, and offers remaining() (never below 0.0) and expired() (true at exactly the deadline).",
  "expectedFunction": "compare",
  "hints": [
    "A receive is an event too: take the maximum, then add one.",
    "x is before y when every count in x is at most y's and the stamps differ. If neither is at most the other, they're concurrent.",
    "Return dict(self.clock), not self.clock, or a caller's change becomes your clock's history.",
    "Store monotonic() + seconds once. wall() is called only to fill started_at_wall."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "lamport",
      "name": "Lamport rules",
      "description": "Local, send and receive events; old messages still count; invalid times are refused.",
      "visibility": "public",
      "testId": "cd_lamport_rules",
      "points": 15
    },
    {
      "id": "not-causality",
      "name": "Smaller isn't earlier",
      "description": "Two unconnected processes still get ordered Lamport numbers.",
      "visibility": "public",
      "testId": "cd_lamport_is_not_causality",
      "points": 10
    },
    {
      "id": "vector",
      "name": "Vector clocks",
      "description": "Stamps merge element-wise and are returned as copies.",
      "visibility": "public",
      "testId": "cd_vector_clocks",
      "points": 15
    },
    {
      "id": "compare",
      "name": "Compare stamps",
      "description": "Equal, before, after and concurrent, with missing names counted as 0.",
      "visibility": "public",
      "testId": "cd_compare",
      "points": 15
    },
    {
      "id": "wall-jumps",
      "name": "Wall jumps ignored",
      "description": "Moving the wall clock forward or back never changes the deadline.",
      "visibility": "hidden",
      "testId": "cd_deadline_ignores_wall_jumps",
      "points": 15
    },
    {
      "id": "boundary",
      "name": "Exact boundary",
      "description": "The deadline expires at exactly its length, and remaining() never goes negative.",
      "visibility": "hidden",
      "testId": "cd_deadline_boundary",
      "points": 10
    },
    {
      "id": "randomized",
      "name": "Generated histories",
      "description": "120 generated message histories: compare matches true causality, and Lamport order respects it.",
      "visibility": "hidden",
      "testId": "cd_randomized_causality",
      "points": 20
    }
  ],
  "tags": [
    "clocks",
    "lamport-clocks",
    "vector-clocks",
    "monotonic-time",
    "distributed-systems"
  ]
});
