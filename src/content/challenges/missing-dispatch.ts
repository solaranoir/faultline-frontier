import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Missing Dispatch: Reorder Buffers and Sequence Gaps (issue 330): a sequence buffer that never blocks on a late copy and never skips silently. */
export const missingDispatchChallenge = CodingChallengeSchema.parse({
  "id": "challenge-missing-dispatch",
  "title": "The Missing Dispatch: Hold the Line",
  "description": "Release one stream's events in exact sequence order, recognize late copies, duplicates and conflicts, and handle a gap that won't close.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "class ConflictingEvent(Exception):\n    \"\"\"The same sequence number arrived with a different payload.\"\"\"\n\n\nclass BufferFull(Exception):\n    \"\"\"Too many events are already waiting behind a gap.\"\"\"\n\n\nclass SequenceBuffer:\n    \"\"\"Releases one stream's events in exact sequence order.\n\n    clock is a function returning monotonic seconds (time.monotonic in\n    production, a fake in tests). start is the first sequence number not yet\n    released, for example the stored checkpoint plus one.\n    \"\"\"\n\n    def __init__(self, clock, gap_timeout: float, start: int = 1, capacity: int = 100):\n        self.skipped = []  # (seq, reason) for every event given up on purpose\n\n    @property\n    def checkpoint(self) -> int:\n        \"\"\"The last sequence number released or skipped (start - 1 before any).\"\"\"\n        pass\n\n    def offer(self, seq: int, payload) -> tuple[str, list]:\n        \"\"\"Accept one delivery and return (outcome, released payloads in order).\n\n        outcome is one of:\n          \"released\"         - this delivery let one or more events out\n          \"buffered\"         - it waits for an earlier sequence number\n          \"duplicate\"        - the same seq and an equal payload are already waiting\n          \"already-released\" - seq is at or below the checkpoint; drop it\n        Raise ConflictingEvent if seq is waiting with a different payload.\n        Raise BufferFull if capacity events are already waiting and seq is not\n        the next one needed (the next one is always accepted). Raise ValueError\n        if seq is not an int (bool is not accepted) or is less than 1.\n        A delivery that raises changes nothing.\n        \"\"\"\n        pass\n\n    def stalled(self) -> int | None:\n        \"\"\"Return the missing sequence number once events have waited behind it\n        for at least gap_timeout seconds, measured from when that gap opened;\n        otherwise None. A gap opens when an event is buffered behind a missing\n        number and no gap is open, or when a release leaves events still waiting.\"\"\"\n        pass\n\n    def recover(self, fetch) -> tuple[str, list]:\n        \"\"\"Call fetch(missing_seq) once. If it returns None, return\n        (\"unavailable\", []) and change nothing; otherwise offer the payload\n        and return what offer returns.\"\"\"\n        pass\n\n    def skip(self, seq: int, reason: str) -> list:\n        \"\"\"Give up on the missing event on purpose: record (seq, reason) in\n        skipped, move past it, and return the payloads that are now released.\n        Raise ValueError unless seq is the next missing sequence number.\"\"\"\n        pass\n",
  "instructions": "Implement SequenceBuffer(clock, gap_timeout, start=1, capacity=100). offer(seq, payload) returns (outcome, released): \"released\" with the payloads it let out in order, \"buffered\" if it waits behind a missing number, \"duplicate\" if the same seq is already waiting with an equal payload, or \"already-released\" if seq is at or below the checkpoint. A waiting seq with a different payload raises ConflictingEvent; when capacity events already wait, any seq but the next one raises BufferFull; a seq that is not an int of at least 1 (bool included) raises ValueError. A delivery that raises changes nothing. checkpoint is the last number released or skipped. stalled() returns the missing number once events have waited behind it for gap_timeout seconds of clock(), measured from when that gap opened. recover(fetch) asks fetch(missing) once and offers the result, or returns (\"unavailable\", []) for None. skip(seq, reason) gives up on the missing number on purpose, records (seq, reason) in skipped and returns what is now released. Payloads may be dicts, which can't be ordered.",
  "expectedFunction": "SequenceBuffer",
  "hints": [
    "A dict keyed by sequence number finds the next event in one step: while next_seq in pending, release it. No heap is needed for consecutive numbers.",
    "Check seq < next_seq first. A late copy must never be stored: anything stored below next_seq is never released, and blocks nothing in a dict but everything in a heap.",
    "Compare the payloads before calling something a duplicate. Same number, different content is two events claiming one place.",
    "Start the gap's timer when the gap opens, not on every arrival: a stream of later events behind one missing number shouldn't keep the alarm quiet."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "in-order",
      "name": "Releases in order",
      "description": "Early arrivals wait; the missing event releases everything behind it, and checkpoint follows.",
      "visibility": "public",
      "testId": "rb_releases_in_order",
      "points": 10
    },
    {
      "id": "late-copies",
      "name": "Late copies and duplicates",
      "description": "A redelivered, already-released event is dropped and a waiting duplicate is recognized; neither blocks later events.",
      "visibility": "public",
      "testId": "rb_late_copies_and_duplicates_never_block",
      "points": 12
    },
    {
      "id": "conflicts",
      "name": "Conflicts and dict payloads",
      "description": "The same number with a different payload raises ConflictingEvent and keeps the first; dict payloads are never compared for order.",
      "visibility": "public",
      "testId": "rb_conflicts_and_unorderable_payloads",
      "points": 12
    },
    {
      "id": "capacity",
      "name": "Bounded capacity",
      "description": "A full buffer refuses later events without storing them, still recognizes duplicates, and always accepts the next one.",
      "visibility": "public",
      "testId": "rb_capacity",
      "points": 10
    },
    {
      "id": "start",
      "name": "Checkpoint start and validation",
      "description": "A buffer started at 41 drops 40; invalid sequence numbers raise ValueError; each buffer has its own sequence.",
      "visibility": "public",
      "testId": "rb_start_and_validation",
      "points": 10
    },
    {
      "id": "gap-timeout",
      "name": "Gap timeout",
      "description": "stalled() reports the missing number exactly at gap_timeout, later arrivals don't reset it, and a new gap starts its own timer.",
      "visibility": "hidden",
      "testId": "rb_gap_timeout",
      "points": 12
    },
    {
      "id": "recovery",
      "name": "Recovery",
      "description": "recover asks for the missing number once, keeps waiting if the source has nothing, and releases what it gets.",
      "visibility": "hidden",
      "testId": "rb_recovery",
      "points": 12
    },
    {
      "id": "skip",
      "name": "Skip on purpose",
      "description": "Only the missing number can be skipped; skipping records the reason, releases what waited, and restarts the gap timer if events still wait.",
      "visibility": "hidden",
      "testId": "rb_skip",
      "points": 10
    },
    {
      "id": "randomized",
      "name": "Shuffled redeliveries",
      "description": "150 shuffled streams with duplicates and late copies release each payload exactly once, in order, up to the first gap.",
      "visibility": "hidden",
      "testId": "rb_randomized",
      "points": 12
    }
  ],
  "tags": [
    "reorder-buffer",
    "sequence-numbers",
    "event-driven",
    "testing"
  ]
});
