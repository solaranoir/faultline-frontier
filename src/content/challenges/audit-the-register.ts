import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for One Truth, Many Copies: Testing Linearizability (issue 334): stage 3 of the replicated store. */
export const auditTheRegisterChallenge = CodingChallengeSchema.parse({
  "id": "challenge-audit-the-register",
  "title": "Audit the Register: Stage 3 of the Replicated Store",
  "description": "Record operation histories on an injected clock, then search for a linearization of a read-write register, or show there is none.",
  "difficulty": "advanced",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Audit the Register: stage 3 of the replicated store (issue 334).\n\nScope: completed, successful operations on one read-write register, with every\ntimestamp from the one injected clock. Pending operations are recorded but left\nout of history(); an unfinished write might or might not have taken effect, which\nthis checker does not model. Passing histories are evidence, not proof.\n\"\"\"\nfrom collections.abc import Callable\nfrom typing import NamedTuple\n\n\nclass Op(NamedTuple):\n    client: str\n    kind: str          # \"write\" or \"read\"\n    value: int         # the value written, or the value the read returned\n    start: float       # invocation time\n    end: float         # response time\n\n\ndef validate(history: list[Op]) -> None:\n    # TODO: ValueError for an unknown kind or an operation that ends before it starts.\n    raise NotImplementedError\n\n\nclass Recorder:\n    def __init__(self, clock: Callable[[], float]) -> None:\n        self.clock = clock\n\n    def invoke(self, client: str, kind: str, value: int | None = None) -> int:\n        raise NotImplementedError\n\n    def complete(self, op_id: int, value: int | None = None) -> None:\n        raise NotImplementedError\n\n    def pending(self) -> list[int]:\n        raise NotImplementedError\n\n    def history(self) -> list[Op]:\n        raise NotImplementedError\n\n\ndef linearization(history: list[Op], initial: int) -> list[Op] | None:\n    # TODO: one order of the operations that respects real time and the register\n    # specification (each read returns the latest preceding write, or initial), or None.\n    raise NotImplementedError\n",
  "instructions": "Implement validate(history), Recorder(clock) and linearization(history, initial). validate raises ValueError for a kind other than \"read\" or \"write\", or an operation whose end is before its start. Recorder.invoke(client, kind, value=None) records the start time from clock() and returns a new operation ID; a write carries its value, a read carries none, and a client may have only one operation in flight (ValueError otherwise). complete(op_id, value=None) records the end time; a read completes with the value it returned (0 is a value), a write with none; completing an unknown or finished operation raises ValueError. history() returns completed operations as Op tuples in invocation order; pending() returns the IDs still in flight. linearization validates, then returns one order of all the operations in which no operation comes after one that started after it finished (a.end < b.start means a precedes b; touching intervals overlap) and every read returns the latest preceding write's value, or initial. Return None if no such order exists, and [] for an empty history.",
  "expectedFunction": "linearization",
  "hints": [
    "Search depth-first: pick an operation that nothing still unplaced must precede, check it against the register, recurse, and undo on failure.",
    "An operation can go next only if no other unplaced operation ended before it started.",
    "Two reads that are each fine with the write alone can still be impossible together: that's the new-old inversion."
  ],
  "timeLimitSeconds": 15,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "intervals",
      "name": "Recorded intervals",
      "description": "Start and end times come from the clock; pending operations stay out of history().",
      "visibility": "public",
      "testId": "ar_recorder_intervals",
      "points": 10
    },
    {
      "id": "rules",
      "name": "Recorder rules",
      "description": "Kinds, values, one operation per client, and double completion are checked.",
      "visibility": "public",
      "testId": "ar_recorder_rules",
      "points": 10
    },
    {
      "id": "legal",
      "name": "Legal overlaps",
      "description": "Overlapping operations may take either order, and the witness says which.",
      "visibility": "public",
      "testId": "ar_overlapping_histories_are_legal",
      "points": 15
    },
    {
      "id": "illegal",
      "name": "Stale reads",
      "description": "A read after a completed write must see it; touching intervals overlap.",
      "visibility": "public",
      "testId": "ar_stale_read_is_illegal",
      "points": 15
    },
    {
      "id": "inversion",
      "name": "New-old inversion",
      "description": "A recorded inversion has no linearization, though each read alone does.",
      "visibility": "hidden",
      "testId": "ar_audit_new_old_inversion",
      "points": 15
    },
    {
      "id": "validation",
      "name": "Malformed histories",
      "description": "Unknown kinds and backwards intervals are rejected, not judged.",
      "visibility": "hidden",
      "testId": "ar_validation",
      "points": 10
    },
    {
      "id": "randomized",
      "name": "Three hundred histories",
      "description": "Histories from a register and mutated ones, compared with a brute-force search.",
      "visibility": "hidden",
      "testId": "ar_randomized",
      "points": 25
    }
  ],
  "tags": [
    "linearizability",
    "history-checking",
    "consistency-models",
    "testing",
    "distributed-systems"
  ]
});
