import { LessonSchema } from "../../schemas/lesson";

/** When Clocks Disagree (issue 337): wall, monotonic and logical time; Lamport and vector clocks; deadlines tested on independent clocks. */
export const clocksDisagreeLesson = LessonSchema.parse({
  id: "lesson-clocks-disagree",
  slug: "clocks-disagree",
  title: "When Clocks Disagree: Wall, Monotonic, and Logical Time",
  summary:
    "Three clocks answer three questions: when something happened, how long it took, and what could have caused what. Use each for its own job, order events with Lamport clocks, detect concurrency with vector clocks, and test deadlines by moving each clock on its own.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-clocks-disagree",
  estimatedMinutes: 30,
  learningObjectives: [
    "Choose wall-clock, monotonic or logical time for timestamps, durations and event order.",
    "Apply Lamport's rules to local, send and receive events, and say what a smaller Lamport time does and doesn't prove.",
    "Tell causally ordered events from concurrent ones with vector clocks.",
    "Test a deadline by moving the wall clock and the monotonic clock independently.",
  ],
  prerequisites: [
    "The Out-of-Order Outpost: Version Guards, Redelivery, and Quarantine",
    "The Missing Dispatch: Reorder Buffers and Sequence Gaps",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The order saga's logs say the shipping service answered fifty milliseconds before the payment service asked. Nobody's code is wrong: the two machines' clocks disagree. Before the saga's recovery can be trusted, the Outpost needs to know which clock answers which question, and which questions no clock can answer.",
    },
    {
      type: "text",
      content:
        "1. Three clocks, three questions. The wall clock (time.time(), datetime.now(timezone.utc)) says when something happened in human terms: put it in logs and records, always with a time zone. The monotonic clock (time.monotonic()) measures elapsed time on one machine: its value means nothing on its own, but the difference between two readings is never negative. A logical clock has nothing to do with seconds: it counts events, so it can order them even when the machines' clocks disagree.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Three clocks answer three different questions."""

import time
from datetime import datetime, timezone


def test_wall_clock_says_when_in_human_terms():
    stamp = datetime.now(timezone.utc)  # for logs and records people read
    assert stamp.tzinfo is timezone.utc  # always store it with a time zone


def test_monotonic_clock_measures_elapsed_time():
    start = time.monotonic()  # meaningless on its own: only differences count
    elapsed = time.monotonic() - start
    assert elapsed >= 0  # never negative, even if the wall clock is set back


def test_logical_clock_counts_causal_steps():
    # A logical clock has nothing to do with seconds: it counts events.
    counter = 0
    for _ in ("receive order", "reserve stock", "send confirmation"):
        counter += 1
    assert counter == 3`,
      explanation:
        "Each clock is right for its own question and wrong for the others. A wall timestamp measures nothing reliably; a monotonic reading identifies no moment; a logical counter knows no seconds.",
    },
    {
      type: "text",
      content:
        "2. Why wall clocks disagree. Every machine's oscillator drifts. NTP corrects the drift by slewing (running the clock slightly fast or slow) or, after a large error, by stepping it: the wall clock can jump forward, or back, at any moment. Even well-synchronized servers differ by milliseconds, and a virtual machine resumed from a pause can be off by seconds until the next correction. So a timestamp from machine A and one from machine B can't establish which event came first when they're close together. The monotonic clock never steps backwards, but its readings are only comparable on the machine and boot that produced them: sending a monotonic value to another server, or storing it across a restart, compares two unrelated counters.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Synchronization narrows skew; it never removes it. Don't order events from different machines by wall time, and never subtract a monotonic reading taken on one machine from one taken on another.",
    },
    {
      type: "text",
      content:
        "3. Lamport clocks. Leslie Lamport's rules give each process a counter. A local event adds one. Sending is an event: add one, and the message carries the new value. Receiving is an event too: set the counter to the larger of your own and the message's, then add one. The result: if event a happened before event b (a came first in the same process, or a sent a message whose receipt led to b), then a's Lamport time is smaller than b's. A message orders send before receive even when the wall clocks put the reply first.",
    },
    {
      type: "code",
      language: "python",
      code: `"""A Lamport clock: one counter per process, carried on every message."""


class LamportClock:
    def __init__(self) -> None:
        self.time = 0

    def local(self) -> int:
        """Something happened here: a write, a decision."""
        self.time += 1
        return self.time

    def send(self) -> int:
        """Sending is an event too; the message carries the new time."""
        self.time += 1
        return self.time

    def receive(self, message_time: int) -> int:
        """Jump past everything the sender had seen, then count the receipt."""
        self.time = max(self.time, message_time) + 1
        return self.time`,
      explanation:
        "Three rules, one counter. receive() takes the maximum before adding one, so the receipt is later than everything the sender had seen.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Happened-before implies a smaller timestamp. The converse is false."""

from lamport import LamportClock


def test_a_message_orders_send_before_receive_despite_skew():
    a, b = LamportClock(), LamportClock()
    a_wall, b_wall = 36000.000 + 0.5, 36000.020 - 0.5  # A runs fast, B slow
    sent = a.send()
    received = b.receive(sent)
    assert b_wall < a_wall  # the wall clocks put the reply first
    assert sent < received  # the message makes receive come after send


def test_events_in_one_process_are_ordered():
    a = LamportClock()
    first, second = a.local(), a.local()
    assert first < second


def test_a_smaller_timestamp_does_not_mean_happened_before():
    a, b = LamportClock(), LamportClock()
    b.local()
    b.local()
    b_event = b.local()  # b's third local event: time 3
    a_event = a.local()  # a's first local event: time 1
    # No message connects them: they are concurrent. Yet 1 < 3, so sorting by
    # Lamport time puts a_event first, as if it could have caused b_event.
    assert a_event < b_event
    # Lamport order is one consistent total order, not a record of causality.`,
      explanation:
        "The third test is the one people forget: two processes that never exchanged a message still get numbers, and the smaller number says nothing about cause. Lamport order is one consistent total order, not a record of causality.",
    },
    {
      type: "text",
      content:
        "4. What a smaller number doesn't prove: vector clocks. Happened-before implies a smaller Lamport time, but a smaller Lamport time doesn't imply happened-before. To tell 'before' from 'concurrent', keep one counter per process: a vector clock. A local event or send adds one to your own entry; a receive takes the element-wise maximum, then adds one to your own. Event x happened before y exactly when every entry of x is at most y's and the vectors differ. If neither is at most the other, the events are concurrent: no message chain connects them, and either could be applied first. The cost is one entry per process, which is why systems that need it (conflict detection in replicated stores, for example) bound or prune the set of writers.",
    },
    {
      type: "code",
      language: "python",
      code: `"""A vector clock: one counter per process, so concurrency is visible."""


def compare(x: dict[str, int], y: dict[str, int]) -> str:
    names = x.keys() | y.keys()
    le = all(x.get(n, 0) <= y.get(n, 0) for n in names)
    ge = all(x.get(n, 0) >= y.get(n, 0) for n in names)
    if le and ge:
        return "equal"
    if le:
        return "before"
    if ge:
        return "after"
    return "concurrent"


class VectorClock:
    def __init__(self, name: str) -> None:
        self.name = name
        self.clock: dict[str, int] = {}

    def local(self) -> dict[str, int]:
        self.clock[self.name] = self.clock.get(self.name, 0) + 1
        return dict(self.clock)

    send = local  # sending is a local event whose stamp travels

    def receive(self, stamp: dict[str, int]) -> dict[str, int]:
        for name, count in stamp.items():
            self.clock[name] = max(self.clock.get(name, 0), count)
        return self.local()`,
      explanation:
        "compare() treats a missing name as 0, so stamps from different sets of processes can still be compared.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Vector clocks tell 'before' from 'concurrent', at a cost per process."""

from vector import VectorClock, compare


def test_causality_and_concurrency_are_both_detected():
    a, b = VectorClock("a"), VectorClock("b")
    b.local()
    b.local()
    b_event = b.local()  # {"b": 3}
    a_event = a.local()  # {"a": 1}
    assert compare(a_event, b_event) == "concurrent"  # Lamport said 1 < 3
    stamp = a.send()  # {"a": 2}
    reply = b.receive(stamp)  # {"a": 2, "b": 4}
    assert compare(stamp, reply) == "before"
    assert compare(a_event, reply) == "before"  # a_event led to the message`,
      explanation:
        "The same history as the Lamport test: the vector clock reports the two first events as concurrent, where Lamport time ordered them 1 and 3.",
    },
    {
      type: "text",
      content:
        "5. Deadlines on the right clock. A local deadline is a duration, so measure it on the monotonic clock and keep the wall clock for the log line. Test that claim the only way it can fail: move the two clocks independently. Advancing both together (real time passing) can't tell a correct deadline from one computed on the wall clock; stepping the wall clock alone can.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Two deadlines: one measured on the wall clock, one on the monotonic clock."""

import time
from collections.abc import Callable

Clock = Callable[[], float]


class WallDeadline:
    """Wrong for durations: setting the wall clock moves the deadline."""

    def __init__(self, seconds: float, wall: Clock = time.time) -> None:
        self._wall = wall
        self._expires_at = wall() + seconds

    def expired(self) -> bool:
        return self._wall() >= self._expires_at


class Deadline:
    """Measures elapsed time on the monotonic clock; records wall time for logs."""

    def __init__(
        self, seconds: float, monotonic: Clock = time.monotonic, wall: Clock = time.time
    ) -> None:
        self._monotonic = monotonic
        self._expires_at = monotonic() + seconds
        self.started_at_wall = wall()  # for a log line, never for arithmetic

    def remaining(self) -> float:
        return max(0.0, self._expires_at - self._monotonic())

    def expired(self) -> bool:
        return self._monotonic() >= self._expires_at`,
      explanation:
        "Deadline takes both clocks as parameters, so a test can drive each one. started_at_wall is recorded for logs and never used in arithmetic.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Move each clock on its own, and see which deadline notices."""

from deadlines import Deadline, WallDeadline


class Clocks:
    def __init__(self) -> None:
        self.wall_now = 1_800_000_000.0  # seconds since 1970, set by NTP or a person
        self.mono_now = 5_000.0  # seconds since boot, only ever moves forward

    def wall(self) -> float:
        return self.wall_now

    def monotonic(self) -> float:
        return self.mono_now

    def elapse(self, seconds: float) -> None:  # real time passes: both move
        self.wall_now += seconds
        self.mono_now += seconds


def test_a_wall_clock_step_back_does_not_extend_the_deadline():
    c = Clocks()
    good = Deadline(2.0, monotonic=c.monotonic, wall=c.wall)
    naive = WallDeadline(2.0, wall=c.wall)
    c.elapse(1.0)
    c.wall_now -= 3600  # NTP corrects the wall clock back an hour
    c.elapse(1.0)
    assert good.expired()  # two real seconds passed
    assert not naive.expired()  # thinks it has an hour and a second left


def test_a_wall_clock_step_forward_does_not_expire_it_early():
    c = Clocks()
    good = Deadline(2.0, monotonic=c.monotonic, wall=c.wall)
    naive = WallDeadline(2.0, wall=c.wall)
    c.wall_now += 3600  # someone fixes a clock that was an hour slow
    assert not good.expired() and good.remaining() == 2.0
    assert naive.expired()  # gave up without waiting at all


def test_the_boundary_is_exact():
    c = Clocks()
    good = Deadline(2.0, monotonic=c.monotonic, wall=c.wall)
    c.mono_now += 1.999
    assert not good.expired()
    c.mono_now += 0.001
    assert good.expired() and good.remaining() == 0.0`,
      explanation:
        "An NTP step back of an hour makes the wall-clock deadline think it has an hour left; a step forward makes it give up at once. The monotonic deadline ignores both and expires at exactly two seconds.",
    },
    {
      type: "text",
      content:
        "20-MINUTE LAB: When Clocks Disagree, a graded challenge in the Proving Grounds. Implement LamportClock, VectorClock with compare(), and a Deadline on injected clocks. Hidden tests generate a hundred message histories between three processes, compute true causality from the message graph, and check that compare() agrees and that Lamport order respects it.",
    },
    {
      type: "text",
      content:
        "6. Debrief. Wall time for records, monotonic time for durations on one machine, logical time for order across machines. A Lamport clock gives every event a number consistent with causality, but a smaller number only rules out 'b caused a'; vector clocks can say 'concurrent'. Clock synchronization narrows skew without removing it, so a saga that orders steps by wall timestamps from different services orders them by accident. The next lessons test claims like these with generated inputs instead of hand-picked ones.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Two services log events with wall-clock timestamps. How do you tell which happened first? Within a few milliseconds you can't, from wall time alone: clocks drift, NTP steps them, and synchronization only bounds the error. If the events are connected by messages, carry a logical clock: Lamport times give an order consistent with causality, and vector clocks also show when two events are concurrent. If they aren't connected, there may be no 'first' that matters, and the system should be designed so that either order is acceptable or a single owner sequences them.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Ask each clock only the question it can answer. Wall time says when, monotonic time says how long, and only messages say what could have caused what.",
    },
  ],
  simulationId: "sim-clocks-disagree",
  quizId: "quiz-clocks-disagree",
  tags: ["clocks", "clock-skew", "lamport-clocks", "vector-clocks", "monotonic-time"],
  published: true,
  version: 1,
});
