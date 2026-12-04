import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 20 (November 4) and the November 18 daily. Issues #30, #44. */
export const vanishingCheckpointLesson = LessonSchema.parse({
  id: "lesson-vanishing-checkpoint-01",
  slug: "vanishing-checkpoint",
  title: "The Vanishing Checkpoint: Offsets, Fencing, and Durable Progress",
  summary:
    "Two briefs, one module about recording progress honestly: fenced leader writes, monotonic reads, contiguous offset commits, checkpoints that commit with their effects, rebalancing, partial batches, queue shutdown, AsyncExitStack, deterministic cancellation tests, and resumable async generators. Ends with a graded challenge.",
  category: "distributed-systems",
  difficulty: "advanced",
  estimatedMinutes: 60,
  learningObjectives: [
    "Reject a stale leader's writes with a fencing token checked in the storage's UPDATE",
    "Keep a session's reads from moving backward with a high-water version",
    "Commit offsets only through a contiguous range of finished messages, even with concurrent workers",
    "Commit a business effect and its checkpoint together, and test a crash at every boundary between them",
    "Fence a rebalanced partition's results by consumer-group generation",
    "Choose per-record or whole-batch transactions and test a crash partway through a batch",
    "Shut down queue workers so every accepted item completes, on Python 3.12 and 3.13+",
    "Test cancellation, shielded commits, and partial resource acquisition deterministically",
  ],
  prerequisites: [
    "The Stale Marshal: Race Conditions at the Frontier",
    "The Expiring Claim: Leases, Clocks, Deadlocks, and Transaction Retries",
    "A Controlled Outcome for Every Message: Rebalancing, Poison Messages, and Load Shedding",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: A Radio Atlas consumer reads propagation events from a partition. It handles offset 104 slowly and 105 quickly, then crashes. On restart it resumes from its checkpoint, and whether event 104 is replayed, applied twice, or silently lost depends entirely on what that checkpoint claimed. This module merges two briefs about recording progress: who may write (fencing), what a reader may see (monotonic reads), and what a consumer may claim is done (offsets and checkpoints). It ends with a graded challenge: The Vanishing Checkpoint.",
    },

    // 1. Split-brain
    {
      type: "text",
      content:
        "1. Split-brain prevention. After a network partition, two coordinators can each believe they are the leader. Leader election (through a consensus system such as etcd or ZooKeeper) picks one, but the old leader does not find out until it next talks to someone, and it may keep writing in the meantime. The Stale Marshal and The Expiring Claim built fencing tokens in Python; here the check moves into the storage's own UPDATE, so it is atomic without any application lock.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3


def write_forecast(db, forecast_id, prediction, token):
    # Storage rejects any token not newer than the last one it accepted.
    cursor = db.execute(
        "UPDATE forecasts SET prediction = ?, fencing_token = ? "
        "WHERE id = ? AND fencing_token < ?",
        (prediction, token, forecast_id, token),
    )
    db.commit()
    return cursor.rowcount == 1


def test_old_leader_cannot_write_after_partition():
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE forecasts (id INT PRIMARY KEY, prediction TEXT, fencing_token INT)")
    db.execute("INSERT INTO forecasts VALUES (42, 'unknown', 0)")

    assert write_forecast(db, 42, "fading", token=104)      # A, the leader before the partition
    assert write_forecast(db, 42, "reachable", token=105)   # B is elected during the partition
    assert not write_forecast(db, 42, "fading", token=104)  # A runs on, still believing it leads

    row = db.execute("SELECT prediction, fencing_token FROM forecasts WHERE id = 42").fetchone()
    assert row == ("reachable", 105)`,
      explanation:
        "The WHERE clause accepts a write only if its token is newer than the stored one, and the same statement records the new token. rowcount tells the caller whether it still leads. Testing tip: give the new leader token 105 while the old one keeps 104, then let the old one keep running; its write must change nothing. Election alone is not enough: the storage has to refuse stale leaders.",
    },

    // 2. Monotonic reads
    {
      type: "text",
      content:
        "2. Monotonic reads. What Happened vs What Is Known covered read-your-writes: a client sees its own updates. Monotonic reads is a different guarantee: once a client has seen version 12, it never sees an older version afterward, even when its next request lands on a lagging replica. Track the highest version the session has seen and require every later read to meet it.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass

import pytest


class ConsistencyUnavailable(Exception):
    pass


@dataclass
class Replica:
    name: str
    version: int
    value: str


class Session:
    """Remembers the newest version this client has seen."""

    def __init__(self):
        self.high_water = 0

    def read(self, replicas):
        for replica in replicas:  # in routing order: nearest first
            if replica.version >= self.high_water:
                self.high_water = replica.version
                return replica.value
        raise ConsistencyUnavailable(f"no replica at version {self.high_water} or newer")


def test_reads_never_move_backward():
    a = Replica("A", 12, "reachable")
    b = Replica("B", 10, "fading")
    session = Session()

    assert session.read([a]) == "reachable"       # sees version 12
    assert session.read([b, a]) == "reachable"    # B is nearer but too old: skip it
    with pytest.raises(ConsistencyUnavailable):
        session.read([b])                         # only B is reachable: say so

    b.version, b.value = 12, "reachable"          # replication catches up
    assert session.read([b]) == "reachable"


def test_a_new_session_may_read_the_lagging_replica():
    assert Session().read([Replica("B", 10, "fading")]) == "fading"`,
      explanation:
        "The session skips replica B (version 10) after seeing 12 and reads from A instead. When only B is reachable it raises ConsistencyUnavailable rather than returning older data; waiting for B to catch up is the third valid choice. A new session has no high-water mark, so version 10 is fine for it. In a real system the high-water version travels with the client, for example in a cookie or a response header.",
    },

    // 3. Offsets
    {
      type: "text",
      content:
        "3. Consumer offset recovery. A consumer records its position in a partition as an offset. In Kafka, committing offset 102 means everything below 102 is consumed, so a consumer that commits before the business effect is durable can lose a message in a crash. With concurrent workers there is a subtler trap: offset 105 finishes before 104. Committing 106 then would tell the broker that 104 is done too.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio


class OffsetTracker:
    """Commits only through a contiguous run of finished offsets."""

    def __init__(self, next_commit):
        self.next_commit = next_commit  # Kafka style: the next offset to read
        self.done = set()

    def finished(self, offset):
        self.done.add(offset)
        while self.next_commit in self.done:
            self.done.remove(self.next_commit)
            self.next_commit += 1


def test_the_interview_question():
    tracker = OffsetTracker(100)
    for offset in (100, 101, 103, 104):
        tracker.finished(offset)
    assert tracker.next_commit == 102  # 102 is unfinished, so 103 and 104 wait

    tracker.finished(102)
    assert tracker.next_commit == 105


async def concurrent_workers_never_commit_past_unfinished_work():
    tracker = OffsetTracker(104)
    release = {offset: asyncio.Event() for offset in (104, 105, 106)}
    commits = []

    async def handle(offset):
        await release[offset].wait()
        tracker.finished(offset)
        commits.append(tracker.next_commit)

    async with asyncio.TaskGroup() as tg:
        for offset in release:
            tg.create_task(handle(offset))
        await asyncio.sleep(0)
        release[105].set()  # 105 finishes first...
        release[106].set()
        await asyncio.sleep(0)
        assert tracker.next_commit == 104  # ...but committing 106 would skip 104
        release[104].set()

    assert commits == [104, 104, 107]


def test_concurrent_workers_never_commit_past_unfinished_work():
    asyncio.run(concurrent_workers_never_commit_past_unfinished_work())`,
      explanation:
        "OffsetTracker records finished offsets and advances next_commit only while the next offset is finished. The first test is the brief's interview question: with 100, 101, 103, and 104 done, the safe commit is 102. The second test uses Events to make 105 and 106 finish before 104 inside a TaskGroup; next_commit stays at 104 until 104 is done, then jumps to 107. Any finished work beyond the commit point is replayed after a crash, so the handler must be idempotent.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Inject a crash at three points and check each one: before processing (the message is replayed), after the database commit (replayed, and deduplicated by event ID), and after the offset commit (not replayed, and nothing is lost). Completion and acknowledgment are different events.",
    },

    // 4. Checkpoint-before-commit
    {
      type: "text",
      content:
        "4. Checkpoint-before-commit failures. A checkpoint is the same idea for your own processing: the last event you can prove is done. If it is advanced before the business update commits, a crash in between leaves a checkpoint that claims work which never happened, and the restart skips that work forever. When the checkpoint lives in the same database as the effect, commit them in one transaction. When it cannot (a broker offset, for example), commit the effect first and make replay idempotent.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3

import pytest


class Crash(Exception):
    pass


def make_db():
    db = sqlite3.connect(":memory:", isolation_level=None)
    db.executescript(
        "CREATE TABLE totals (id INTEGER PRIMARY KEY, amount INTEGER);"
        "CREATE TABLE progress (id INTEGER PRIMARY KEY, last_offset INTEGER);"
        "INSERT INTO totals VALUES (1, 0); INSERT INTO progress VALUES (1, 0);"
    )
    return db


def checkpoint_first(db, offset, amount, crash_between=False):
    db.execute("UPDATE progress SET last_offset = ?", (offset,))  # commits at once
    if crash_between:
        raise Crash
    db.execute("UPDATE totals SET amount = amount + ?", (amount,))


def atomic(db, offset, amount, crash_between=False):
    db.execute("BEGIN")
    try:
        db.execute("UPDATE totals SET amount = amount + ?", (amount,))
        if crash_between:
            raise Crash
        db.execute("UPDATE progress SET last_offset = ?", (offset,))
    except BaseException:
        db.execute("ROLLBACK")
        raise
    db.execute("COMMIT")


def state(db):
    total = db.execute("SELECT amount FROM totals").fetchone()[0]
    last = db.execute("SELECT last_offset FROM progress").fetchone()[0]
    return total, last


@pytest.mark.parametrize("process, after_crash", [
    (checkpoint_first, (0, 7)),  # the checkpoint claims 7, but 7 never happened
    (atomic, (0, 0)),            # nothing happened, and nothing is claimed
])
def test_crash_between_effect_and_checkpoint(process, after_crash):
    db = make_db()
    with pytest.raises(Crash):
        process(db, offset=7, amount=70, crash_between=True)
    assert state(db) == after_crash`,
      explanation:
        "The same crash, injected between the two writes, has opposite outcomes. checkpoint_first leaves the checkpoint at 7 with no effect, so event 7 is gone. atomic rolls back both, so the checkpoint still says 0 and the restart processes event 7. Testing tip: name every commit boundary in your code and inject a crash at each one; the graded challenge at the end does exactly that.",
    },

    // 5. Rebalancing
    {
      type: "text",
      content:
        "5. Rebalancing during in-flight work. A Controlled Outcome for Every Message covered how a rebalance moves partitions between consumers. The new case here is the worker that is paused when it happens: consumer A is in the middle of a message, the partition moves to B, B finishes the same message, and then A resumes and writes its result. This is split-brain again, at the partition level, and the fix is the same: fence results with the consumer-group generation, or deduplicate in the same transaction as the effect.",
    },
    {
      type: "code",
      language: "python",
      code: `import threading


class PartitionStore:
    """Results are fenced by the consumer-group generation that owned the partition."""

    def __init__(self):
        self.lock = threading.Lock()
        self.generation = 1
        self.results = {}

    def rebalance(self):
        with self.lock:
            self.generation += 1
            return self.generation

    def save(self, key, value, generation):
        with self.lock:
            if generation != self.generation:
                return False  # this worker lost the partition
            self.results[key] = value
            return True


def test_paused_consumer_cannot_overwrite_new_owner():
    store = PartitionStore()
    paused, resume = threading.Event(), threading.Event()
    outcome = {}

    def consumer_a(generation):
        paused.set()
        resume.wait(timeout=5)  # a long GC pause, or a slow downstream call
        outcome["a"] = store.save("forecast-42", "stale result", generation)

    a = threading.Thread(target=consumer_a, args=(store.generation,))
    a.start()
    assert paused.wait(timeout=5)

    generation_b = store.rebalance()  # the partition moves to B
    assert store.save("forecast-42", "fresh result", generation_b)

    resume.set()
    a.join(timeout=5)
    assert outcome["a"] is False
    assert store.results["forecast-42"] == "fresh result"`,
      explanation:
        "Two Events pause consumer A at a known point (no sleeps). The rebalance raises the generation to 2, B saves its result, and A's late save carrying generation 1 is refused. Kafka exposes the same idea as the group generation and member epoch, and rejects offset commits from a consumer that lost its partition, but your own database will only reject A's write if you check for it.",
    },

    // 6. Partial batches
    {
      type: "text",
      content:
        "6. Partial batch commits and itertools.batched(). Batching writes reduces overhead, but it does not make them atomic. A worker processes 100 records, commits 60, and crashes. What the restart must redo depends on the transaction boundary: per record, only the unfinished records; per batch, the whole interrupted batch. Either way, replay must not repeat the 60 that are done. Python 3.12's itertools.batched() groups any iterable into tuples without loading all of it.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
from itertools import batched

import pytest


class Crash(Exception):
    pass


def test_batched_edges():
    assert list(batched(range(12), 5)) == [(0, 1, 2, 3, 4), (5, 6, 7, 8, 9), (10, 11)]
    assert list(batched([], 5)) == []


def make_db():
    db = sqlite3.connect(":memory:", isolation_level=None)
    db.execute("CREATE TABLE records (id INTEGER PRIMARY KEY, status TEXT)")
    db.execute("CREATE TABLE effects (record_id INTEGER)")  # one row per business effect
    db.executemany("INSERT INTO records VALUES (?, 'pending')", [(i,) for i in range(1, 101)])
    return db


def apply(db, record_id):
    db.execute("INSERT INTO effects VALUES (?)", (record_id,))
    db.execute("UPDATE records SET status = 'done' WHERE id = ?", (record_id,))


def pending(db):
    rows = db.execute("SELECT id FROM records WHERE status = 'pending' ORDER BY id")
    return [row[0] for row in rows]


def run(db, size, crash_after=None):
    for batch in batched(pending(db), size):
        db.execute("BEGIN")
        try:
            for record_id in batch:
                apply(db, record_id)
                if record_id == crash_after:
                    raise Crash
        except BaseException:
            db.execute("ROLLBACK")
            raise
        db.execute("COMMIT")


@pytest.mark.parametrize("size, durable_after_crash", [
    (1, 59),   # per-record transactions: everything before record 60 survives
    (25, 50),  # whole batches of 25: records 51-60 roll back with their batch
])
def test_crash_at_record_60_then_resume(size, durable_after_crash):
    db = make_db()
    with pytest.raises(Crash):
        run(db, size, crash_after=60)
    assert len(pending(db)) == 100 - durable_after_crash

    run(db, size)  # resume: only pending records are read again
    effects = [row[0] for row in db.execute("SELECT record_id FROM effects ORDER BY record_id")]
    assert effects == list(range(1, 101))  # every record once, no duplicates`,
      explanation:
        "batched() returns a shorter final tuple and nothing at all for empty input, both worth a test. With per-record transactions 59 records survive the crash at record 60; with batches of 25, records 51 to 60 roll back together and 50 survive. The resume reads only pending records, so in both cases every record ends with exactly one effect. Per-record transactions waste less work after a crash; larger batches are faster when nothing fails.",
    },

    // 7. Queue shutdown
    {
      type: "text",
      content:
        "7. Shutting down queue workers. Python 3.13 added asyncio.Queue.shutdown(): new put() calls raise QueueShutDown, workers drain what is already queued, and get() raises QueueShutDown once the queue is empty. shutdown(immediate=True) is different: it discards queued items and can let join() return with work never done. Faultline's runner uses Python 3.12, which has no shutdown(), so the portable protocol is a sentinel per worker, put after all the real work.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import sys

import pytest

STOP = object()


async def sentinel_shutdown_on_312():
    queue = asyncio.Queue()
    done = []

    async def worker():
        while (item := await queue.get()) is not STOP:
            done.append(item)
            await asyncio.sleep(0)

    workers = [asyncio.create_task(worker()) for _ in range(3)]
    for item in range(20):
        await queue.put(item)
    for _ in workers:
        await queue.put(STOP)  # one sentinel per worker, after all real work
    await asyncio.wait_for(asyncio.gather(*workers), timeout=5)

    assert sorted(done) == list(range(20))  # every accepted item, exactly once


async def queue_shutdown_on_313():
    queue = asyncio.Queue()
    done = []

    async def worker():
        while True:
            try:
                item = await queue.get()
            except asyncio.QueueShutDown:
                return
            try:
                done.append(item)
                await asyncio.sleep(0)
            finally:
                queue.task_done()

    workers = [asyncio.create_task(worker()) for _ in range(3)]
    for item in range(20):
        queue.put_nowait(item)
    await asyncio.sleep(0)  # processing is under way
    queue.shutdown()        # stop accepting; queued items still drain

    with pytest.raises(asyncio.QueueShutDown):
        queue.put_nowait(99)
    await asyncio.wait_for(queue.join(), timeout=5)
    await asyncio.gather(*workers)

    assert sorted(done) == list(range(20))


def test_sentinel_shutdown_on_312():
    asyncio.run(sentinel_shutdown_on_312())


@pytest.mark.skipif(sys.version_info < (3, 13), reason="Queue.shutdown() is new in 3.13")
def test_queue_shutdown_on_313():
    asyncio.run(queue_shutdown_on_313())`,
      explanation:
        "Both tests enqueue 20 observations for three workers and check that each one completes exactly once. The 3.12 version stops each worker with its own sentinel; the 3.13 version calls shutdown() while work is under way, then checks that a late put_nowait() is refused. The second test is skipped on 3.12. Every wait has a timeout, so a broken shutdown fails the test instead of hanging it.",
    },

    // 8. AsyncExitStack
    {
      type: "text",
      content:
        "8. AsyncExitStack for partial acquisition (a recap). Redundancy Is Not Resilience introduced AsyncExitStack with this exact failure: the third of three connections is refused, and the first two must still be closed even though the operation never got started. The brief repeats it because a consumer that opens several sources at startup is the usual place it goes wrong, so here it is as a short test.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextlib import AsyncExitStack, asynccontextmanager

import pytest

events = []


@asynccontextmanager
async def connect(name, fail=False):
    if fail:
        raise ConnectionError(f"{name} refused")
    events.append(f"open {name}")
    try:
        yield name
    finally:
        events.append(f"close {name}")


async def fetch_all(sources):
    async with AsyncExitStack() as stack:
        connections = [await stack.enter_async_context(connect(*source)) for source in sources]
        return [f"data from {c}" for c in connections]


async def partial_acquisition_is_cleaned_up():
    events.clear()
    with pytest.raises(ConnectionError):
        await fetch_all([("radio",), ("relay",), ("archive", True)])
    assert events == ["open radio", "open relay", "close relay", "close radio"]


def test_partial_acquisition_is_cleaned_up():
    asyncio.run(partial_acquisition_is_cleaned_up())`,
      explanation:
        "When connect('archive') raises, the stack unwinds the two connections it already holds, in reverse order, before the error reaches the caller. Without the stack, the list comprehension would leave both open. The same structure works for a dynamic set of locks, sessions, or temporary files.",
    },

    // 9. Cancellation
    {
      type: "text",
      content:
        "9. Deterministic cancellation tests and asyncio.shield(). Cancellation bugs are hard to reproduce when tests sleep for arbitrary times. Use Events to put the coroutine exactly at the point you want to cancel, and wrap every wait in asyncio.wait_for() so a regression fails with a timeout. Remember that cancel() is a request: the task may still be running its cleanup. shield() keeps an inner operation (such as a commit) running when its caller is cancelled, so the caller can find out how it ended instead of assuming it rolled back.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest


async def cancel_waits_for_cleanup():
    started, cleanup_may_finish, cleaned_up = asyncio.Event(), asyncio.Event(), asyncio.Event()

    async def worker():
        try:
            started.set()
            await asyncio.sleep(3600)
        finally:
            await cleanup_may_finish.wait()  # e.g. flushing a buffer
            cleaned_up.set()

    task = asyncio.create_task(worker())
    await asyncio.wait_for(started.wait(), timeout=1)  # a regression fails, never hangs
    task.cancel()
    await asyncio.sleep(0)
    assert not cleaned_up.is_set()  # cancel() only asked; cleanup is still running

    cleanup_may_finish.set()
    with pytest.raises(asyncio.CancelledError):
        await asyncio.wait_for(task, timeout=1)
    assert cleaned_up.is_set()


async def shield_lets_the_caller_observe_the_commit():
    commit_started, commit_may_finish = asyncio.Event(), asyncio.Event()
    observed = []

    async def commit_transaction():
        commit_started.set()
        await commit_may_finish.wait()
        return "committed"

    async def commit_safely():
        commit = asyncio.create_task(commit_transaction())
        try:
            return await asyncio.shield(commit)
        except asyncio.CancelledError:
            observed.append(await commit)  # find out what actually happened
            raise

    caller = asyncio.create_task(commit_safely())
    await asyncio.wait_for(commit_started.wait(), timeout=1)
    caller.cancel()  # shutdown arrives mid-commit
    await asyncio.sleep(0)
    commit_may_finish.set()

    with pytest.raises(asyncio.CancelledError):
        await asyncio.wait_for(caller, timeout=1)
    assert observed == ["committed"]  # not "rolled back", which the caller might assume


def test_cancel_waits_for_cleanup():
    asyncio.run(cancel_waits_for_cleanup())


def test_shield_lets_the_caller_observe_the_commit():
    asyncio.run(shield_lets_the_caller_observe_the_commit())`,
      explanation:
        "In the first test a second Event holds the cleanup open: right after cancel() the cleanup has not finished, which is exactly what code that only requests cancellation gets wrong. In the second, shutdown cancels the caller mid-commit; the shielded commit carries on, and the caller records that it committed before re-raising. The Success Nobody Heard About showed that shield() is not durability. A second cancellation, or the process being killed, still needs the replay-safe design from sections 3 and 4.",
    },

    // 10. Async generators
    {
      type: "text",
      content:
        "10. Async generators that resume from a checkpoint. Async generators stream records without loading them all, and they compose: a filter generator can wrap a source generator. Because the source starts after the checkpoint, a failed stream resumes exactly where durable progress ended.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest


class StreamBroke(Exception):
    pass


async def source(records, start_after, fail_after=None):
    for count, record in enumerate((r for r in records if r["offset"] > start_after), 1):
        yield record
        if count == fail_after:
            raise StreamBroke


async def valid_events(stream):
    async for event in stream:
        if event["valid"]:
            yield event


async def consume(records, store, fail_after=None):
    async for event in valid_events(source(records, store["checkpoint"], fail_after)):
        store["applied"].append(event["offset"])  # effect and checkpoint together
        store["checkpoint"] = event["offset"]


async def resume_from_checkpoint_after_stream_failure():
    records = [{"offset": n, "valid": n != 4} for n in range(1, 11)]
    store = {"checkpoint": 0, "applied": []}

    with pytest.raises(StreamBroke):
        await consume(records, store, fail_after=5)
    assert store == {"checkpoint": 5, "applied": [1, 2, 3, 5]}

    await consume(records, store)
    assert store["applied"] == [1, 2, 3, 5, 6, 7, 8, 9, 10]


def test_resume_from_checkpoint_after_stream_failure():
    asyncio.run(resume_from_checkpoint_after_stream_failure())`,
      explanation:
        "The stream breaks after its fifth record. Record 4 is invalid and skipped, so the checkpoint is 5 and the applied list holds 1, 2, 3, and 5. The resumed run starts after offset 5 and finishes the rest without repeating anything. Here the effect and the checkpoint are updated together; if they were separate writes, this is where a crash test from section 4 belongs.",
    },

    // Lab
    {
      type: "text",
      content:
        "15-MINUTE LAB: The Vanishing Checkpoint, a graded challenge in the Proving Grounds. Implement CheckpointProcessor.run() over SQLite: ten events, a balances table for the business effect, an applied table for deduplication, a quarantine table, and a progress row for the checkpoint. The tests crash your worker at named boundaries (before commit, after the effect, after the checkpoint) and restart it. Public tests: a normal run, a crash after event 6 (the restart finishes 7 to 10), a crash before the checkpoint (no duplicate effect), a crash before commit (nothing durable, checkpoint stays at 5), and an invalid event 8 quarantined durably while processing continues. A hidden test crashes at every boundary of every event and redelivers one event at a new offset.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus (not graded): process the events concurrently with asyncio.TaskGroup, using the OffsetTracker from section 3 so the progress row only advances through a contiguous range. Then write the pytest fixture the brief suggests: one that takes a crash point as a parameter and runs every test at every boundary.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: A Kafka consumer processes messages concurrently. Offset 105 finishes before offset 104. Can you commit offset 106? Not safely while 104 is unfinished. Committing 106 says every earlier offset in the partition is consumed, so after a crash the consumer would resume at 106 and skip 104. Track finished offsets and advance the commit only through a contiguous range of messages whose effects are durable; with 104 pending, the safe commit is 104. Anything finished beyond that point may be replayed, so the handler must be idempotent.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Completion and acknowledgment are different events. A checkpoint is a claim about durable progress: never advance it beyond what your system can prove has safely completed, and test a crash between every pair of steps.",
    },
  ],
  simulationId: "sim-vanishing-checkpoint-01",
  quizId: "quiz-vanishing-checkpoint-01",
  codingChallengeId: "challenge-vanishing-checkpoint",
  tags: [
    "checkpoints",
    "offsets",
    "fencing-tokens",
    "consistency",
    "sqlite",
    "asyncio",
    "crash-testing",
  ],
  published: true,
  version: 1,
});
