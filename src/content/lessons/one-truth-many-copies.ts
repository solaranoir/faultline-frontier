import { LessonSchema } from "../../schemas/lesson";

/** One Truth, Many Copies (issue 334): linearizability, a small history checker with its scope stated, and how it differs from other consistency models. */
export const oneTruthManyCopiesLesson = LessonSchema.parse({
  id: "lesson-one-truth-many-copies",
  slug: "one-truth-many-copies",
  title: "One Truth, Many Copies: Testing Linearizability",
  summary:
    "A history is linearizable if every operation can be placed at one instant inside its own interval, in an order a single register would allow. Check small histories by search, find the new-old inversion that quorum overlap allows, and say exactly what a passing check does and doesn't prove.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-audit-the-register",
  estimatedMinutes: 35,
  learningObjectives: [
    "Decide whether a short register history is linearizable from invocation and response intervals.",
    "Recognise a new-old inversion and explain why each read alone is legal.",
    "State the scope and cost of a brute-force checker: completed operations, one register, factorial time.",
    "Distinguish linearizability from sequential consistency, eventual consistency and serializability, and Knossos from Elle.",
  ],
  prerequisites: [
    "Copies Have Obligations: Quorum Reads and Writes",
    "The Late Dispatch: Replication Lag and Read Consistency",
    "When Clocks Disagree: Wall, Monotonic, and Logical Time",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The quorum store returned 5.0 to one reader and then 4.3 to the next. Is that a bug? Only a definition can say. Linearizability is the strongest common answer to 'what may clients observe', and it can be checked: record what each client asked and when it got its answer, then search for a story a single copy could have told.",
    },
    {
      type: "text",
      content:
        "1. Intervals and precedence. Each operation has an invocation (start) and a response (end); between them its effect is unknown to the observer. Operation a precedes b in real time when a ended before b started. Operations whose intervals overlap are concurrent, and either order is acceptable. A history is linearizable if every operation can be given a linearization point, one instant inside its own interval, such that taking the operations in point order is legal for the sequential specification: for a register, each read returns the most recent preceding write, or the initial value.",
    },
    {
      type: "code",
      language: "python",
      code: `"""A brute-force linearizability checker for one read-write register.

Scope: completed, successful operations on a single register. Pending operations,
failed or timed-out operations, and timestamps from unsynchronized hosts are out of
scope. It tries every order, so it costs O(n!) and suits histories of a few
operations: a teaching tool, not Knossos.
"""
from itertools import permutations
from typing import NamedTuple


class Op(NamedTuple):
    client: str
    kind: str          # "write" or "read"
    value: int         # the value written, or the value the read returned
    start: float       # invocation
    end: float         # response


def validate(history: list[Op]) -> None:
    for op in history:
        if op.kind not in ("read", "write"):
            raise ValueError(f"unknown operation kind {op.kind!r}")
        if op.start > op.end:
            raise ValueError(f"{op} responds before it was invoked")


def precedes(a: Op, b: Op) -> bool:
    """Real-time order: a finished before b was invoked."""
    return a.end < b.start


def linearization(history: list[Op], initial: int) -> list[Op] | None:
    """Return one legal order that respects real time, or None if there is none."""
    validate(history)
    for order in permutations(history):
        if any(precedes(later, earlier)
               for i, earlier in enumerate(order) for later in order[i + 1:]):
            continue                                   # breaks real-time order
        current = initial
        for op in order:
            if op.kind == "write":
                current = op.value
            elif op.value != current:
                break                                  # a read saw the wrong value
        else:
            return list(order)
    return None


def is_linearizable(history: list[Op], initial: int) -> bool:
    return linearization(history, initial) is not None`,
      explanation:
        "The docstring states the scope: completed, successful operations on one register, timestamps from one clock. linearization() returns a witness order or None; validate() refuses histories it can't judge rather than giving a confident wrong answer.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

from checker import Op, is_linearizable, linearization


def test_stale_read_after_completed_write_is_not_linearizable():
    history = [Op("A", "write", 20, start=0.0, end=1.0),
               Op("B", "read", 10, start=2.0, end=3.0)]   # began after the write ended
    assert not is_linearizable(history, initial=10)


def test_overlapping_read_may_return_either_value():
    for seen in (10, 20):
        history = [Op("A", "write", 20, start=0.0, end=2.0),
                   Op("B", "read", seen, start=1.0, end=3.0)]   # overlaps the write
        assert is_linearizable(history, initial=10)


def test_the_witness_places_each_operation_at_a_point_inside_its_interval():
    history = [Op("A", "write", 20, start=0.0, end=4.0),
               Op("B", "read", 20, start=1.0, end=2.0),
               Op("C", "read", 10, start=0.5, end=1.5)]
    order = linearization(history, initial=10)
    assert [op.client for op in order] == ["C", "A", "B"]   # C before the write, B after it


def test_new_old_inversion_is_not_linearizable():
    history = [Op("A", "write", 20, start=0.0, end=10.0),   # a slow write
               Op("B", "read", 20, start=1.0, end=2.0),     # sees the new value...
               Op("C", "read", 10, start=3.0, end=4.0)]     # ...then a later read sees the old
    assert not is_linearizable(history, initial=10)
    each_alone = [history[:2], [history[0], history[2]]]
    assert all(is_linearizable(h, initial=10) for h in each_alone)   # only together are they wrong


def test_malformed_histories_are_rejected_not_judged():
    with pytest.raises(ValueError):
        is_linearizable([Op("A", "cas", 20, 0.0, 1.0)], initial=10)
    with pytest.raises(ValueError):
        is_linearizable([Op("A", "write", 20, 2.0, 1.0)], initial=10)`,
      explanation:
        "The witness test shows linearization points at work: C's read of 10 is placed before the slow write and B's read of 20 after it, though all three overlap. The inversion test is the quorum store's history: each read is fine alone with the write, and together they need the write to happen both before B and after C.",
    },
    {
      type: "text",
      content:
        "2. Cost and scope. Trying every order costs O(n!) in the worst case: 120 orders for 5 operations, 40,320 for 8, about 3.6 million for 10. The original lesson called this 'expensive'; it is factorial, which limits brute force to a handful of operations. Real checkers prune: Wing and Gong's search and its descendants place operations one at a time and backtrack, which is what the graded challenge asks for, and partition independent keys. Three things this checker leaves out make real histories harder. A pending operation, one that never returned, may or may not have taken effect, so a checker must try both. An uncertain outcome (a timeout) is pending forever. And timestamps from different hosts' clocks can't establish precedence, as When Clocks Disagree showed, so histories are recorded on one clock or with bounds on skew.",
    },
    {
      type: "code",
      language: "python",
      code: `from itertools import permutations

from checker import Op, validate


def is_sequentially_consistent(history: list[Op], initial: int) -> bool:
    """Some legal order that keeps each client's own order; real time is ignored."""
    validate(history)
    for order in permutations(history):
        keeps_program_order = all(
            not (a.client == b.client and b.start < a.start)
            for i, a in enumerate(order) for b in order[i + 1:])
        if not keeps_program_order:
            continue
        current = initial
        for op in order:
            if op.kind == "write":
                current = op.value
            elif op.value != current:
                break
        else:
            return True
    return False`,
      explanation:
        "Sequential consistency keeps each client's own order and ignores real time between clients. The same search, with a weaker precedence rule.",
    },
    {
      type: "code",
      language: "python",
      code: `from math import factorial

from checker import Op, is_linearizable
from models import is_sequentially_consistent


def test_sequentially_consistent_but_not_linearizable():
    history = [Op("A", "write", 20, start=0.0, end=1.0),
               Op("B", "read", 10, start=2.0, end=3.0)]
    assert is_sequentially_consistent(history, initial=10)    # order: B's read, then A's write
    assert not is_linearizable(history, initial=10)


def test_neither_when_one_client_reads_backwards():
    history = [Op("A", "write", 20, start=0.0, end=1.0),
               Op("B", "read", 20, start=2.0, end=3.0),
               Op("B", "read", 10, start=4.0, end=5.0)]     # B saw 20, then 10, with no write of 10
    assert not is_sequentially_consistent(history, initial=10)


def test_the_brute_force_cost_is_factorial():
    assert [factorial(n) for n in (5, 8, 10, 12)] == [120, 40_320, 3_628_800, 479_001_600]`,
      explanation:
        "A read that starts after a completed write and returns the old value is sequentially consistent (order the read first) but not linearizable. A client that reads 20 and then 10, with nobody writing 10 again, is neither.",
    },
    {
      type: "text",
      content:
        "3. Four models, four questions. Linearizability: single-object operations appear atomic and respect real time. Sequential consistency: one total order exists that respects each client's program order, not real time across clients. Eventual consistency: replicas converge if writes stop; no promise about any single read. Serializability is about transactions over many objects: the outcome equals some serial order of whole transactions, with no real-time requirement (strict serializability adds one). They answer different questions, so a system can be serializable and still show a stale read, or linearizable per key and still allow write skew across keys.",
    },
    {
      type: "text",
      content:
        "4. Knossos and Elle. Both come from Jepsen, and they check different things. Knossos checks histories of single objects (registers, queues, sets) for linearizability, by a pruned search like this one. Elle checks transactional histories for isolation anomalies (serializability, snapshot isolation and weaker levels) by inferring dependencies between transactions, typically from list-append or register workloads, and looking for cycles. Use Knossos-style checking for 'is this key linearizable?' and Elle-style checking for 'do these transactions have an isolation anomaly?'.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "A passing check is evidence about the histories you recorded, not proof that the implementation is correct. Generate many histories with concurrency and injected faults, and treat one failing history as a definite bug.",
    },
    {
      type: "text",
      content:
        "25-MINUTE LAB: Audit the Register, stage 3 of the replicated store, a graded challenge in the Proving Grounds. Build a Recorder that timestamps invocations and responses on an injected clock, and a linearization search that returns a witness or None. Reproduce the new-old inversion from the quorum store and show it has no linearization, then pass three hundred generated histories checked against an independent brute force.",
    },
    {
      type: "text",
      content:
        "5. Debrief. Linearizability is checkable: intervals, real-time precedence and a sequential specification turn 'is this right?' into a search. The search is factorial, so keep histories small and prune; its scope is narrow, so say so in the checker; and its verdict on passing histories is evidence, not proof. Name the model you promise, because stale reads, inversions and write skew are bugs under one model and allowed under another. The next lessons turn to Python's tools for coordinating the tasks that produce these histories.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: What is the difference between eventual consistency, sequential consistency and linearizability? Eventual consistency: replicas converge if updates stop and propagation succeeds. Sequential consistency: all operations appear in one total order that preserves each client's own program order. Linearizability: operations appear atomic, and the order respects real time across clients. Follow-up: can a system be sequentially consistent but not linearizable? Yes: a read that starts after another client's write has completed may still return the old value, because sequential consistency doesn't require the global order to follow real time.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Define what clients may observe, then check recorded histories against that definition. A history that fails is a bug; histories that pass are evidence.",
    },
  ],
  simulationId: "sim-one-truth-many-copies",
  quizId: "quiz-one-truth-many-copies",
  tags: ["linearizability", "consistency-models", "history-checking", "testing", "distributed-systems"],
  published: true,
  version: 1,
});
