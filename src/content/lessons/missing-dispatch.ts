import { LessonSchema } from "../../schemas/lesson";

/** Issue 330: the reorder-buffer material from The Out-of-Order Outpost, corrected and expanded. */
export const missingDispatchLesson = LessonSchema.parse({
  id: "lesson-missing-dispatch",
  slug: "missing-dispatch",
  title: "The Missing Dispatch: Reorder Buffers and Sequence Gaps",
  summary:
    "Ledger entries 1, 3 and 4 have arrived; 2 has not. Some streams can't be applied out of order, so they must wait. Build a reorder buffer that a late copy can't block, that refuses conflicting events, stays bounded, notices a gap that won't close, and restarts from a durable checkpoint instead of from whatever was in memory.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-missing-dispatch",
  estimatedMinutes: 35,
  learningObjectives: [
    "Tell streams that need strict order from replacement-state events that need only a version guard",
    "Separate message ID, entity ID, entity version, broker offset and sequence number",
    "Show how a late copy or a duplicate blocks a naive heap buffer forever, and fix it",
    "Choose between a heap and a dict for exact-sequence release, with their invariants and costs",
    "Bound the buffer, detect a gap with an injected monotonic clock, and recover without skipping silently",
    "Distinguish received, released, applied and checkpointed events, and restart from the checkpoint",
  ],
  prerequisites: [
    "The Echo That Arrived Twice: Replay-Safe Consumers",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Outpost's ledger keeps a running balance for each account, and every entry carries a sequence number. Entries 1, 3 and 4 for account A arrive in that order; entry 2 is stuck somewhere behind a slow relay. Applying 3 before 2 would print a balance that never existed, so the ledger has to wait. The last consumer waited with a heap, and one Thursday a redelivered copy of entry 1 stopped the ledger for the rest of the day without a single error. This lesson builds the buffer that waits correctly, and knows when to stop waiting.",
    },
    {
      type: "text",
      content:
        "1. When order is the meaning. Some events replace state: 'account A is now active, version 3'. For those, only the newest version matters, and The Out-of-Order Outpost handles them with a version guard; nothing needs to wait. Some events are effects that must all be applied but commute, like deposits to a total, which need deduplication rather than ordering. And some streams are strictly ordered: a ledger with running balances, a log replayed into a replica, a sequence of edits to one document. Each entry depends on the one before, so it can't be applied early or skipped. Only that last kind needs a reorder buffer. Five identifiers get confused here. The message ID names one delivery's content, for deduplication. The entity ID names the thing that changes (account A). The entity version counts changes to that entity. The broker offset is a position in a broker's partition, assigned by the broker and meaningful only there. The sequence number is assigned by the producer of one stream, one after another with no gaps, and it is what the buffer orders by.",
    },
    {
      type: "text",
      content:
        "2. The heap that stopped the ledger. The original buffer pushed every (seq, event) pair onto a heapq min-heap and released from the top while heap[0] was the next expected number. A heap keeps one invariant: every parent is no larger than its children, so heap[0] is always the smallest item. That is all it promises. A redelivered copy of an entry that was already released is smaller than everything else, so it sits at heap[0] for good: it is never equal to the next expected number, so nothing pops it, and nothing behind it is released. A duplicate of a waiting entry does the same thing one step later. And when two items share a sequence number, the tuple comparison falls through to the payloads, which fails with TypeError if they are dicts.",
    },
    {
      type: "code",
      language: "python",
      code: `"""The original heap buffer: three ways one bad arrival stops the stream."""

import heapq

import pytest


class NaiveBuffer:
    def __init__(self):
        self.next_seq, self.heap = 1, []

    def receive(self, seq, event):
        heapq.heappush(self.heap, (seq, event))
        released = []
        while self.heap and self.heap[0][0] == self.next_seq:
            released.append(heapq.heappop(self.heap)[1])
            self.next_seq += 1
        return released


def test_a_late_copy_of_a_released_event_blocks_everything_behind_it():
    buffer = NaiveBuffer()
    assert buffer.receive(1, "a") == ["a"]
    assert buffer.receive(1, "a") == []  # a redelivery of 1: pushed, never popped
    assert buffer.receive(3, "c") == []
    assert buffer.receive(2, "b") == []  # 2 is next, but heap[0] is the stale 1
    assert buffer.heap[0][0] == 1  # stuck for good: nothing ever removes it


def test_a_duplicate_pending_event_blocks_after_its_twin_is_released():
    buffer = NaiveBuffer()
    buffer.receive(2, "b")
    buffer.receive(2, "b")  # the same event, delivered twice while waiting
    assert buffer.receive(1, "a") == ["a", "b"]
    assert buffer.receive(3, "c") == []  # the second 2 now sits at the front


def test_equal_sequence_numbers_compare_the_payloads():
    heap = []
    heapq.heappush(heap, (2, {"amount": 5}))
    with pytest.raises(TypeError):  # dicts can't be ordered, so the tie can't be broken
        heapq.heappush(heap, (2, {"amount": 7}))`,
      explanation:
        "Executable with pytest. Each test is a real failure of the original buffer: a late copy of a released entry, a duplicate of a waiting one, and a tie between two dict payloads. The first two raise nothing; the stream simply stops, which is the worst way to fail.",
    },
    {
      type: "text",
      content:
        "3. A buffer a late copy can't block. Decide what every delivery means before storing it. A sequence number below the next expected one was already released: drop it. One that is already waiting is a duplicate if the payload is equal, and a conflict if it is not; two different events can't share a place in the stream, so raise rather than pick one. Then store it, and release while the next number is present. For consecutive integers a dict is the natural structure: pending[seq] finds the next entry in O(1), and nothing is ever compared but the numbers. A heap earns its place when 'next' isn't known exactly, such as releasing whatever has the earliest timestamp, or in a scheduler that runs the job due soonest; that is a priority queue, and pushing and popping cost O(log n). HeapBuffer below keeps the same contract with a heap of numbers beside the dict of payloads, so ties never compare payloads. Capacity is the last rule: a gap that never closes would otherwise grow the buffer until the process runs out of memory, so past a limit refuse new arrivals (leaving them unacknowledged, for the broker to redeliver), but always accept the next one, because only it can drain the buffer.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Two reorder buffers with one contract: release events in exact sequence order."""

import heapq


class ConflictingEvent(Exception):
    """The same sequence number arrived with a different payload."""


class BufferFull(Exception):
    """Too many events are waiting behind a gap."""


class DictBuffer:
    """Exact-sequence lookup: the next event is always pending[next_seq]."""

    def __init__(self, start: int = 1, capacity: int = 1000):
        self.next_seq = start  # the first sequence not yet released (from a checkpoint)
        self.capacity = capacity
        self.pending: dict[int, object] = {}

    def offer(self, seq: int, payload) -> tuple[str, list]:
        if seq < self.next_seq:
            return "already-released", []  # a late copy: drop it, never store it
        if seq in self.pending:
            if self.pending[seq] != payload:
                raise ConflictingEvent(seq)  # two different events can't share a number
            return "duplicate", []
        if seq != self.next_seq and len(self.pending) >= self.capacity:
            raise BufferFull(seq)  # refuse, so the broker keeps it and redelivers later
        self.pending[seq] = payload
        released = []
        while self.next_seq in self.pending:  # O(1) per step
            released.append(self.pending.pop(self.next_seq))
            self.next_seq += 1
        return ("released" if released else "buffered"), released


class HeapBuffer(DictBuffer):
    """The same contract on a min-heap of sequence numbers.

    The dict still holds the payloads (so ties never compare payloads, and
    duplicates are caught before they reach the heap); the heap only orders
    the numbers. Useful when "next" isn't known exactly, such as releasing by
    timestamp; for consecutive integers the dict alone is enough.
    """

    def __init__(self, start: int = 1, capacity: int = 1000):
        super().__init__(start, capacity)
        self.heap: list[int] = []

    def offer(self, seq: int, payload) -> tuple[str, list]:
        if seq < self.next_seq:
            return "already-released", []
        if seq in self.pending:
            if self.pending[seq] != payload:
                raise ConflictingEvent(seq)
            return "duplicate", []
        if seq != self.next_seq and len(self.pending) >= self.capacity:
            raise BufferFull(seq)
        self.pending[seq] = payload
        heapq.heappush(
            self.heap, seq
        )  # O(log n); heap[0] is the smallest waiting number
        released = []
        while self.heap and self.heap[0] == self.next_seq:
            released.append(self.pending.pop(heapq.heappop(self.heap)))
            self.next_seq += 1
        return ("released" if released else "buffered"), released`,
      explanation:
        "Two implementations of one contract. offer returns an outcome and the payloads it released, in order. start is where to resume: the stored checkpoint plus one. A buffer serves one stream; keep one per stream (per account, per partition key), because each has its own sequence.",
    },
    {
      type: "code",
      language: "python",
      code: `"""One contract, run against both buffers."""

import pytest

from buffers import BufferFull, ConflictingEvent, DictBuffer, HeapBuffer


@pytest.fixture(params=[DictBuffer, HeapBuffer], ids=["dict", "heap"])
def make(request):
    return request.param


def test_releases_in_order_and_holds_early_arrivals(make):
    buffer = make()
    assert buffer.offer(3, "c") == ("buffered", [])
    assert buffer.offer(1, "a") == ("released", ["a"])
    assert buffer.offer(2, "b") == ("released", ["b", "c"])


def test_late_copies_and_duplicates_never_block(make):
    buffer = make()
    buffer.offer(1, "a")
    assert buffer.offer(1, "a") == ("already-released", [])
    assert buffer.offer(3, "c") == ("buffered", [])
    assert buffer.offer(3, "c") == ("duplicate", [])
    assert buffer.offer(2, "b") == ("released", ["b", "c"])
    assert buffer.offer(4, "d") == ("released", ["d"])  # nothing stale left behind


def test_a_conflicting_payload_is_an_error_not_a_duplicate(make):
    buffer = make()
    buffer.offer(2, {"amount": 5})
    with pytest.raises(ConflictingEvent):
        buffer.offer(2, {"amount": 7})


def test_capacity_refuses_more_waiting_events_but_always_accepts_the_next(make):
    buffer = make(capacity=2)
    buffer.offer(3, "c")
    buffer.offer(4, "d")
    with pytest.raises(BufferFull):
        buffer.offer(5, "e")
    assert buffer.offer(1, "a") == ("released", ["a"])  # the next one is never refused


def test_starts_from_a_checkpoint(make):
    buffer = make(start=41)  # 1 to 40 were applied before the restart
    assert buffer.offer(40, "old") == ("already-released", [])
    assert buffer.offer(41, "x") == ("released", ["x"])


def test_each_stream_has_its_own_sequence():
    buffers = {"ledger-A": DictBuffer(), "ledger-B": DictBuffer()}
    assert buffers["ledger-A"].offer(1, "a1") == ("released", ["a1"])
    assert buffers["ledger-B"].offer(2, "b2") == (
        "buffered",
        [],
    )  # B still waits for its own 1`,
      explanation:
        "The fixture runs every contract test against both buffers, so the heap version can't quietly behave differently. The last test shows per-stream isolation: account B's stream waits for its own entry 1, whatever A has released.",
    },
    {
      type: "text",
      content:
        "4. A gap that won't close. Waiting is right for a while. After that, someone needs to know. Record when the current gap opened, using a monotonic clock (time.monotonic, which never jumps when the wall clock is corrected), passed in so tests can control it. A gap opens when an entry is buffered behind a missing number, or when a release leaves entries still waiting; later arrivals behind the same gap don't restart the timer, or a busy stream would never raise the alarm. Once the gap is older than the timeout, report it and try to recover: ask the source of truth (the producer's log, an archive) for the missing entry. Skipping it is a business decision, not a technical one. Skipping a missing ledger entry makes every later balance wrong. Skipping a missing position update for a delivery van may be fine, because the next one replaces it. When skipping is acceptable, do it explicitly, record which number and why, and reconcile later.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Noticing a gap, and recovering from it, with time passed in."""

from buffers import DictBuffer


class GapAwareBuffer(DictBuffer):
    def __init__(self, clock, gap_timeout: float, start: int = 1, capacity: int = 1000):
        super().__init__(start, capacity)
        self.clock = clock  # a monotonic clock: time.monotonic in production
        self.gap_timeout = gap_timeout
        self.waiting_since: float | None = None  # when the current gap was first seen
        self.skipped: list[tuple[int, str]] = []

    def offer(self, seq, payload):
        outcome, released = super().offer(seq, payload)
        if not self.pending:
            self.waiting_since = None  # no gap
        elif self.waiting_since is None or released:
            self.waiting_since = self.clock()  # a new gap starts now
        return outcome, released

    def stalled(self) -> int | None:
        """The missing sequence number, once it has been missing too long."""
        if (
            self.waiting_since is not None
            and self.clock() - self.waiting_since >= self.gap_timeout
        ):
            return self.next_seq
        return None

    def recover(self, fetch) -> tuple[str, list]:
        """Ask the source of truth for the missing event; never guess."""
        seq = self.next_seq
        payload = fetch(seq)
        if payload is None:
            return "unavailable", []  # keep waiting, and keep alerting
        return self.offer(seq, payload)

    def skip(self, seq: int, reason: str) -> list:
        """Give up on the missing event on purpose, and record why.

        Safe only where the stream's meaning allows it: skipping a ledger
        entry makes every later total wrong.
        """
        if seq != self.next_seq or seq in self.pending:
            raise ValueError(f"only the missing event {self.next_seq} can be skipped")
        self.skipped.append((seq, reason))
        self.next_seq += 1
        released = []
        while self.next_seq in self.pending:
            released.append(self.pending.pop(self.next_seq))
            self.next_seq += 1
        self.waiting_since = self.clock() if self.pending else None
        return released`,
      explanation:
        "GapAwareBuffer adds the timer, recovery through a fetch function, and an explicit skip that records its reason. fetch and clock are hooks: production passes a function that reads the producer's log and time.monotonic, and tests pass a dictionary's get and a fake clock.",
    },
    {
      type: "code",
      language: "python",
      code: `"""A fake clock makes gap handling exact; a fetch hook makes recovery testable."""

import pytest

from gaps import GapAwareBuffer


class FakeClock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now


@pytest.fixture
def setup():
    clock = FakeClock()
    return clock, GapAwareBuffer(clock, gap_timeout=30.0)


def test_a_gap_is_reported_only_after_the_timeout(setup):
    clock, buffer = setup
    buffer.offer(1, "a")
    buffer.offer(3, "c")  # 2 is missing from now
    clock.now = 29.9
    assert buffer.stalled() is None
    clock.now = 30.0
    assert buffer.stalled() == 2


def test_recovery_fetches_the_missing_event_from_the_source(setup):
    clock, buffer = setup
    buffer.offer(1, "a")
    buffer.offer(3, "c")
    clock.now = 31.0
    source = {2: "b"}
    assert buffer.recover(source.get) == ("released", ["b", "c"])
    assert buffer.stalled() is None


def test_an_unavailable_event_is_not_skipped_silently(setup):
    clock, buffer = setup
    buffer.offer(3, "c")
    clock.now = 60.0
    assert buffer.recover(lambda seq: None) == ("unavailable", [])
    assert (
        buffer.next_seq == 1 and buffer.stalled() == 1
    )  # still waiting, still visible


def test_skipping_is_explicit_and_recorded(setup):
    clock, buffer = setup
    buffer.offer(2, "b")
    buffer.offer(3, "c")
    assert buffer.skip(1, "expired at source; reconciled by the nightly job") == [
        "b",
        "c",
    ]
    assert buffer.skipped == [(1, "expired at source; reconciled by the nightly job")]
    with pytest.raises(ValueError):
        buffer.skip(9, "not the missing one")


def test_the_gap_timer_restarts_when_a_new_gap_opens(setup):
    clock, buffer = setup
    buffer.offer(2, "b")
    clock.now = 25.0
    buffer.offer(1, "a")  # gap closed
    buffer.offer(4, "d")  # a new gap at 3, starting at 25
    clock.now = 50.0
    assert buffer.stalled() is None
    clock.now = 55.0
    assert buffer.stalled() == 3`,
      explanation:
        "Nothing sleeps. The fake clock moves to 29.9 and 30.0 seconds exactly, so the timeout boundary is tested, not approximated. An unavailable entry leaves the buffer waiting and still stalled, because an alert that silences itself hides the problem.",
    },
    {
      type: "text",
      content:
        "5. Received is not applied. An entry passes through four states. Received: it is in the buffer, in memory, and lost if the process dies. Released: the buffer handed it on in order. Applied: its effect is in the database. Checkpointed: the database also records it as the last applied number, in the same transaction as the effect. Acknowledge to the broker only after the checkpoint commits. On restart, start the buffer at the checkpoint plus one, and let the broker redeliver everything that was received but not applied; the buffer drops anything at or below the checkpoint, so redelivered copies are harmless. Starting at 1 after a restart, or from an in-memory counter, either reapplies old entries or waits forever for numbers that were already applied.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Received, released, applied, checkpointed: only the last two survive a crash."""

import sqlite3

from buffers import DictBuffer

SCHEMA = """
CREATE TABLE IF NOT EXISTS ledger (seq INTEGER PRIMARY KEY, amount INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS checkpoint (
    stream TEXT PRIMARY KEY, last_applied INTEGER NOT NULL
);
"""


class LedgerConsumer:
    def __init__(self, path, stream="ledger-A"):
        self.db = sqlite3.connect(path, isolation_level=None)
        self.db.executescript(SCHEMA)
        self.stream = stream
        row = self.db.execute(
            "SELECT last_applied FROM checkpoint WHERE stream = ?", (stream,)
        ).fetchone()
        self.buffer = DictBuffer(
            start=(row[0] + 1) if row else 1
        )  # resume after the checkpoint
        self.acked: list[int] = []

    def receive(self, seq, amount):
        _, released = self.buffer.offer(seq, (seq, amount))
        for s, a in released:
            self.apply(s, a)

    def apply(self, seq, amount):
        self.db.execute("BEGIN IMMEDIATE")
        try:
            self.db.execute("INSERT INTO ledger VALUES (?, ?)", (seq, amount))
            self.db.execute(
                "INSERT INTO checkpoint VALUES (?, ?) ON CONFLICT (stream) DO UPDATE "
                "SET last_applied = excluded.last_applied",
                (self.stream, seq),
            )  # the entry and the checkpoint commit together
            self.db.execute("COMMIT")
        except BaseException:
            self.db.execute("ROLLBACK")
            raise
        self.acked.append(seq)  # acknowledge only what is durably applied


def test_buffered_events_are_lost_in_a_crash_and_redelivered(tmp_path):
    path = tmp_path / "ledger.db"
    first = LedgerConsumer(path)
    for seq, amount in [(1, 10), (2, -5), (4, 20)]:
        first.receive(seq, amount)
    assert first.acked == [1, 2]  # 4 was received but not released, so not acknowledged
    first.db.close()  # crash: the buffer, and event 4 in it, are gone

    second = LedgerConsumer(path)  # restart from the checkpoint
    assert second.buffer.next_seq == 3
    for seq, amount in [(4, 20), (3, 7)]:  # the broker redelivers 4; 3 finally arrives
        second.receive(seq, amount)
    rows = second.db.execute("SELECT seq, amount FROM ledger ORDER BY seq").fetchall()
    assert rows == [(1, 10), (2, -5), (3, 7), (4, 20)]
    assert second.db.execute("SELECT last_applied FROM checkpoint").fetchone() == (4,)`,
      explanation:
        "A file-backed database, so the restart is real: the second consumer opens the same file and reads the checkpoint. Entry 4 was received before the crash but never acknowledged, so the broker redelivers it, and the ledger ends complete and in order.",
    },
    {
      type: "text",
      content:
        "20-MINUTE LAB: The Missing Dispatch, a graded challenge in the Proving Grounds. Implement SequenceBuffer(clock, gap_timeout, start=1, capacity=100) with offer, stalled, recover, skip and a checkpoint property. The public tests cover in-order release, late copies and duplicates, conflicting and dict payloads, capacity, starting from a checkpoint, and invalid sequence numbers. Hidden tests cover the gap timer's exact boundary, recovery that finds nothing, deliberate skips, and 150 shuffled streams with redeliveries that must release each payload exactly once, in order. Standard library only.",
    },
    {
      type: "text",
      content:
        "6. Debrief. Use a reorder buffer only for streams whose order is their meaning; replacement state needs a version guard, not a wait. Classify each delivery before storing it: already released, duplicate, conflict or new. Bound the buffer but always accept the next entry. Time gaps with an injected monotonic clock, recover from the source of truth, and skip only on purpose, with a record. Acknowledge after the checkpoint commits, and restart from the checkpoint. The Out-of-Order Outpost puts version guards, deduplication and quarantine together in one consumer.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: A consumer must apply a ledger stream in order, and entry 2 is missing. What do you do? Buffer later entries by sequence number and release only the next expected one. Drop late copies of released entries and duplicates of waiting ones, and treat a different payload under the same number as an error. Bound the buffer. Time the gap with a monotonic clock, and when it is too old, alert and fetch the entry from the source. Skip it only if the business says that is safe, and record it. Checkpoint the last applied number with each effect, and acknowledge after the commit, so a restart resumes exactly where the database says it stopped.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Wait for the missing entry on purpose, with a limit, a clock and a record. Never let a copy of the past block the future.",
    },
  ],
  simulationId: "sim-missing-dispatch",
  quizId: "quiz-missing-dispatch",
  tags: ["reorder-buffer", "sequence-numbers", "heapq", "event-driven", "testing"],
  published: true,
  version: 1,
});
