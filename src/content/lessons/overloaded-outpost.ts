import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Editions 22 (November 6) and 23 (November 7), and the November 14 daily. Issues #32, #33, #40. */
export const overloadedOutpostLesson = LessonSchema.parse({
  id: "lesson-overloaded-outpost-01",
  slug: "overloaded-outpost",
  title: "The Overloaded Outpost: Partial Batches, Lag, and Admission Control",
  summary:
    "Three briefs, one module about work arriving faster than it can be done: per-item batch outcomes, failures routed by type, as_completed, parametrized concurrency tests, consumer lag vs queue age, retry ordering, 429 vs 503 admission control, supervised worker pools, batching, and shielded background writes. Ends with a graded challenge.",
  category: "distributed-systems",
  difficulty: "advanced",
  estimatedMinutes: 60,
  learningObjectives: [
    "Return one outcome per record from a batch API, and make retrying the batch safe",
    "Route permanent and transient failures with except* without losing record IDs",
    "Process results in completion order with as_completed, and bound its concurrency separately",
    "Tell consumer lag, queue age, and processing latency apart, and know which one shows falling behind",
    "Keep business order when a failed event is retried after a later one succeeds",
    "Reject excess work with 429 or 503 and Retry-After, without side effects",
    "Supervise a bounded worker pool so one failing job cannot hang shutdown",
  ],
  prerequisites: [
    "Accepting Work Isn't Finishing It: Breakers, Backpressure, and Concurrent Failures",
    "A Controlled Outcome for Every Message: Rebalancing, Poison Messages, and Load Shedding",
    "The Stampede at Cache Creek: Herds, Global Limits, and Exhausted Pools",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The PSK Reporter feed delivers 1,000 observations a second to the Radio Atlas outpost. The database writer manages 800. Every individual write takes 10 ms, every dashboard is green, and the data on the map is already four minutes old and getting older. This module merges three briefs about what to do when work arrives faster than it can be done: say exactly what happened to each record, measure the right thing, and stop accepting work you cannot finish. It ends with a graded challenge: The Overloaded Outpost.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Recap: Accepting Work Isn't Finishing It covered backpressure and except*, A Controlled Outcome for Every Message covered poison messages and dead-letter queues, Don't Multiply the Damage covered retry budgets, and Slow Is Not Down covered bulkheads. This module links back to them and teaches what is new.",
    },

    // 1. Backpressure
    {
      type: "text",
      content:
        "1. Backpressure toward the source. A bounded queue is only half of backpressure. The other half is what happens when it is full: the producer must slow down or be told no. Otherwise the overload just moves into memory. There are two choices, and both need a test: an internal producer can wait in put(), but an API handler should answer immediately with put_nowait() and a rejection.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio


def test_bounded_queue_rejects_or_waits():
    async def scenario():
        queue = asyncio.Queue(maxsize=10)  # the consumer is blocked: nothing is taken

        accepted = rejected = 0
        for job in range(20):
            try:
                queue.put_nowait(job)  # an API handler: answer now, never wait
                accepted += 1
            except asyncio.QueueFull:
                rejected += 1  # becomes a 503 with Retry-After
        assert (accepted, rejected, queue.qsize()) == (10, 10, 10)

        producer = asyncio.create_task(queue.put("late"))  # an internal producer: wait
        await asyncio.sleep(0)
        assert not producer.done()  # blocked: the pressure reaches the source
        await queue.get()  # the consumer frees one slot...
        await asyncio.wait_for(producer, timeout=1)  # ...and the producer continues
        assert queue.qsize() == 10

    asyncio.run(scenario())`,
      explanation:
        "The brief's test: a queue of 10, a blocked consumer, and 20 submissions. put_nowait() accepts 10 and raises QueueFull for the rest, which the API turns into a 503. An internal producer calling put() is suspended instead, and continues the moment the consumer takes one item. The pressure reaches the source either way, and nothing grows without bound.",
    },

    // 2. Batch APIs
    {
      type: "text",
      content:
        "2. Partial failures in batch APIs. A batch endpoint that accepts 100 records must say what happened to each one. All-or-nothing is a valid contract, and so is partial success, but it has to be one of them, documented, and testable. With partial success, the response needs a stable identifier (the input index and the event ID) for every rejected record, and retrying the whole batch after a client timeout must not store anything twice.",
    },
    {
      type: "code",
      language: "python",
      code: `def validate(record):
    if not isinstance(record.get("frequency"), float):
        return "INVALID_FREQUENCY"
    if "timestamp" not in record:
        return "MISSING_TIMESTAMP"
    return None


def submit_batch(records, store):
    """Partial success: one outcome per input index, safe to retry."""
    accepted, errors = 0, []
    for index, record in enumerate(records):
        code = validate(record)
        if code is None and record["event_id"] in store:
            code = "DUPLICATE_EVENT" if record != store[record["event_id"]] else None
            if code is None:
                accepted += 1  # the same record again: already stored, not stored twice
                continue
        if code:
            errors.append({"index": index, "event_id": record.get("event_id"), "code": code})
            continue
        store[record["event_id"]] = record
        accepted += 1
    return {"accepted": accepted, "rejected": len(errors), "errors": errors}


def batch():
    good = [{"event_id": f"e{i}", "frequency": 14.074, "timestamp": i} for i in range(100)]
    good[12]["frequency"] = "fast"
    del good[48]["timestamp"]
    good[76] = {"event_id": "e5", "frequency": 7.0, "timestamp": 76}  # reuses e5's ID
    return good


def test_every_record_gets_an_outcome():
    store = {}
    result = submit_batch(batch(), store)
    assert (result["accepted"], result["rejected"]) == (97, 3)
    assert [(e["index"], e["code"]) for e in result["errors"]] == [
        (12, "INVALID_FREQUENCY"),
        (48, "MISSING_TIMESTAMP"),
        (76, "DUPLICATE_EVENT"),
    ]


def test_retry_after_client_timeout_does_not_duplicate():
    store = {}
    submit_batch(batch(), store)  # the response was lost; the client retries
    again = submit_batch(batch(), store)
    assert (again["accepted"], again["rejected"]) == (97, 3)
    assert len(store) == 97`,
      explanation:
        "The batch has one invalid frequency (index 12), one missing timestamp (48), and one record reusing another record's event ID with different content (76). The response reports 97 accepted and three errors by index and code. The second test is the client timeout: the same batch is sent again, the 97 known records are recognized by event ID and not stored twice, and the response is identical, so the client can retry without thinking.",
    },

    // 3. Failures by type
    {
      type: "text",
      content:
        "3. Routing failures by type with except*. In a batch, invalid data is permanent (quarantine it with its payload and reason) and a database timeout is transient (retry it, a bounded number of times). except* splits an ExceptionGroup by type, but it does not tell you which record failed. Put the record ID on the exception.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio


class InvalidRecord(ValueError):
    def __init__(self, record_id, reason):
        super().__init__(f"{record_id}: {reason}")
        self.record_id = record_id


class DatabaseUnavailable(ConnectionError):
    def __init__(self, record_id):
        super().__init__(f"{record_id}: database unavailable")
        self.record_id = record_id


async def process(record):
    if record["frequency"] == "invalid":
        raise InvalidRecord(record["id"], "invalid frequency")
    if record["id"] == "d":
        raise DatabaseUnavailable(record["id"])


def test_route_failures_by_type_and_keep_record_ids():
    records = [{"id": i, "frequency": f} for i, f in [("a", 14.0), ("b", "invalid"), ("d", 7.0)]]
    quarantine, retry = [], []

    async def scenario():
        try:
            async with asyncio.TaskGroup() as tg:
                for record in records:
                    tg.create_task(process(record))
        except* ValueError as group:
            quarantine.extend(e.record_id for e in group.exceptions)  # permanent
        except* ConnectionError as group:
            retry.extend(e.record_id for e in group.exceptions)  # transient

    asyncio.run(scenario())
    assert quarantine == ["b"] and retry == ["d"]`,
      explanation:
        "Each exception carries record_id, so the ValueError handler collects records to quarantine and the ConnectionError handler collects records to retry. Subclassing the built-in types keeps except* matching simple. Without the ID, you would know that one record failed validation, but not which one to quarantine.",
    },

    // 4. as_completed
    {
      type: "text",
      content:
        "4. asyncio.as_completed(). Results from several providers are often useful one at a time, so one slow provider should not hold back the others. as_completed() yields awaitables in the order they finish. It does not limit how many run at once: every awaitable you pass starts immediately.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio


def test_results_arrive_in_completion_order():
    async def scenario():
        ready = {name: asyncio.Event() for name in "ABC"}

        async def fetch(name):
            await ready[name].wait()
            return name

        tasks = [asyncio.create_task(fetch(name)) for name in "ABC"]
        order = []

        async def release():
            for name in "BCA":  # B finishes first, then C, then A
                ready[name].set()
                await asyncio.sleep(0)

        releaser = asyncio.create_task(release())
        for next_done in asyncio.as_completed(tasks, timeout=1):
            order.append(await next_done)
        await releaser
        return order

    assert asyncio.run(scenario()) == ["B", "C", "A"]


def test_as_completed_does_not_limit_concurrency():
    async def scenario(limit):
        active = peak = 0

        async def call():
            nonlocal active, peak
            async with limit:
                active += 1
                peak = max(peak, active)
                await asyncio.sleep(0)
                active -= 1

        for next_done in asyncio.as_completed([call() for _ in range(50)]):
            await next_done
        return peak

    unlimited = asyncio.Semaphore(1000)
    assert asyncio.run(scenario(unlimited)) == 50  # everything starts at once
    assert asyncio.run(scenario(asyncio.Semaphore(5))) == 5`,
      explanation:
        "Events release the fetches in the order B, C, A, and the loop receives them in exactly that order, with no sleeps or timing assumptions. The timeout argument bounds the whole loop. The second test shows the missing limit: 50 calls all start at once until a semaphore caps them at 5.",
    },

    // 5. Parametrized concurrency tests
    {
      type: "text",
      content:
        "5. Parametrized concurrency tests. A limit that holds for five workers can break at a hundred, or only when a worker raises or is cancelled. Parametrize over worker counts and over failure modes, and check the same invariants every time: the peak never exceeds the limit, and every permit comes back.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest


async def run_workers(worker_count, failure=None):
    semaphore = asyncio.Semaphore(3)
    active = peak = 0

    async def worker(n):
        nonlocal active, peak
        async with semaphore:
            active += 1
            peak = max(peak, active)
            try:
                await asyncio.sleep(0)
                if failure == "raise" and n % 4 == 0:
                    raise ConnectionError(n)
                if failure == "slow" and n % 4 == 0:
                    await asyncio.sleep(3600)
            finally:
                active -= 1

    tasks = [asyncio.create_task(worker(n)) for n in range(worker_count)]
    if failure == "slow":
        await asyncio.sleep(0.01)
        for task in tasks:
            task.cancel()  # a caller gives up
    await asyncio.gather(*tasks, return_exceptions=True)
    return peak, active, semaphore


@pytest.mark.parametrize("failure", [None, "raise", "slow"])
@pytest.mark.parametrize("worker_count", [1, 5, 20, 100])
def test_limit_holds_under_load_errors_and_cancellation(worker_count, failure):
    peak, active, semaphore = asyncio.run(run_workers(worker_count, failure))
    assert peak <= 3
    assert active == 0
    assert semaphore._value == 3  # every permit came back (a private field, fine in a test)`,
      explanation:
        "Two parametrize decorators produce 12 combinations: 1, 5, 20, and 100 workers, each with no failure, raised errors, or cancellation of stuck workers. The finally clause decrements active even on failure; remove it and the raise and slow cases fail. The test reads the semaphore's private _value to confirm no permit leaked, which is fine in a test and nowhere else.",
    },

    // 6. Lag
    {
      type: "text",
      content:
        "6. Consumer lag vs queue age vs processing latency. Three metrics answer three questions. Processing latency: how long does one message take? Consumer lag: how many messages behind is the consumer? Queue age: how old is the oldest message nobody has started? With 1,000 events a second arriving and 800 processed, latency stays at 10 ms while the backlog grows by 200 a second.",
    },
    {
      type: "code",
      language: "python",
      code: `from collections import deque


def simulate(seconds, produced_per_s, consumed_per_s, service_ms=10):
    backlog = deque()  # (offset, produced_at)
    produced = consumed = 0
    for second in range(seconds):
        for _ in range(produced_per_s):
            backlog.append((produced, second))
            produced += 1
        for _ in range(min(consumed_per_s, len(backlog))):
            backlog.popleft()
            consumed += 1
    now = seconds
    return {
        "lag": produced - consumed,  # latest offset minus consumer progress
        "queue_age_s": now - backlog[0][1] if backlog else 0,  # oldest unprocessed
        "processing_ms": service_ms,  # per message, unchanged by the backlog
    }


def test_fast_processing_can_still_fall_behind():
    after_10 = simulate(10, produced_per_s=1_000, consumed_per_s=800)
    after_60 = simulate(60, produced_per_s=1_000, consumed_per_s=800)
    assert after_60["lag"] == 12_000  # 200 events/s for 60 s
    assert after_60["queue_age_s"] > after_10["queue_age_s"]  # data gets staler
    assert after_60["processing_ms"] == after_10["processing_ms"] == 10  # looks healthy


def test_a_consumer_that_keeps_up():
    assert simulate(60, 800, 1_000)["lag"] == 0`,
      explanation:
        "After 60 seconds the lag is 12,000 and the queue age has grown since second 10, while processing latency never moves. An alert on latency alone would never fire. Queue age is the one users feel, because it says how stale the data is. Testing tip: produce at a controlled rate faster than the consumer, and assert that lag and age grow while latency stays flat.",
    },

    // 7. Retry ordering
    {
      type: "text",
      content:
        "7. Retry queues and ordering. Moving a failed message to a delayed retry queue keeps the partition flowing, but changes the order. A subscription is created (100), cancelled (101), and renewed (102). Event 101 fails transiently and is retried after 102 has succeeded. Applied blindly, the retry cancels a renewed subscription.",
    },
    {
      type: "code",
      language: "python",
      code: `def apply_naive(state, event):
    state["status"] = event["status"]


def apply_versioned(state, event):
    if event["seq"] <= state.get("seq", 0):
        return False  # older than what we already applied: skip it
    state.update(status=event["status"], seq=event["seq"])
    return True


EVENTS = {
    100: {"seq": 100, "status": "created"},
    101: {"seq": 101, "status": "cancelled"},
    102: {"seq": 102, "status": "renewed"},
}


def deliver(apply):
    state = {}
    apply(state, EVENTS[100])
    # 101 fails transiently and goes to a delayed retry queue; 102 succeeds meanwhile
    apply(state, EVENTS[102])
    apply(state, EVENTS[101])  # the retry finally runs
    return state["status"]


def test_naive_retry_cancels_a_renewed_subscription():
    assert deliver(apply_naive) == "cancelled"


def test_sequence_check_keeps_business_order():
    assert deliver(apply_versioned) == "renewed"`,
      explanation:
        "The naive handler ends with cancelled. The versioned handler skips any event whose sequence number is not newer than the last one applied, so the late 101 is ignored and the subscription stays renewed. Other options are blocking the key until 101 succeeds, or making each transition check the current state. Not everything needs ordering: independent observations can arrive in any order, but changes to the same entity usually cannot.",
    },

    // 8. Admission control
    {
      type: "text",
      content:
        "8. Admission control: 429 vs 503. 429 Too Many Requests means this client is over its quota; 503 Service Unavailable means the service as a whole cannot take more right now. Both can carry Retry-After. Faultline's own grader works this way: services/runner/src/faultline_runner/main.py returns 429 when one client submits too often, and 503 with Retry-After: 10 when the grading queue is full, releasing the client's rate-limit slot and storing no submission record.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient


def make_app(queue_size=2, per_client=3):
    app = FastAPI()
    app.state.queue = asyncio.Queue(maxsize=queue_size)  # workers are stopped here
    app.state.records = []
    app.state.used = {}

    @app.post("/observations/{client}")
    async def submit(client: str):
        if app.state.used.get(client, 0) >= per_client:
            raise HTTPException(429, "quota exceeded", headers={"Retry-After": "60"})
        try:
            app.state.queue.put_nowait(client)  # check and claim capacity in one step
        except asyncio.QueueFull:
            raise HTTPException(503, "overloaded", headers={"Retry-After": "5"}) from None
        app.state.used[client] = app.state.used.get(client, 0) + 1
        app.state.records.append(client)  # only accepted work creates a record
        return {"status": "accepted"}

    return app


def test_429_for_a_client_quota_503_for_global_overload():
    app = make_app()
    client = TestClient(app)
    assert client.post("/observations/alpha").status_code == 200
    assert client.post("/observations/alpha").status_code == 200
    full = client.post("/observations/beta")
    assert full.status_code == 503 and full.headers["Retry-After"] == "5"
    assert app.state.records == ["alpha", "alpha"]  # the rejection left no trace
    assert app.state.used.get("beta", 0) == 0  # and spent none of beta's quota

    app.state.queue.get_nowait()  # a worker takes one job
    assert client.post("/observations/alpha").status_code == 200
    app.state.queue.get_nowait()
    quota = client.post("/observations/alpha")
    assert quota.status_code == 429 and quota.headers["Retry-After"] == "60"`,
      explanation:
        "put_nowait() checks capacity and claims it in one step, so two requests cannot both see the last free slot. A 503 leaves no record and spends none of the client's quota, which is what lets the client retry safely. Once a worker takes a job, the next request is accepted again; when alpha uses its third submission, it gets 429 with its own Retry-After.",
    },

    // 9. Worker pools
    {
      type: "text",
      content:
        "9. Bounded worker pools and supervision. One task per job plus a semaphore limits how many jobs run, but still creates a task for every job. A pool of N long-lived workers reading a bounded queue limits both. The risk is a worker dying: its share of the queue is never processed, and queue.join() waits forever.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest


async def run_pool(items, process, workers=3, supervised=True):
    queue, failures = asyncio.Queue(maxsize=10), []

    async def worker():
        while True:
            item = await queue.get()
            try:
                if item is None:
                    return
                if supervised:
                    try:
                        await process(item)
                    except Exception as error:  # record it; keep the worker alive
                        failures.append((item, repr(error)))
                else:
                    await process(item)
            finally:
                queue.task_done()

    tasks = [asyncio.create_task(worker()) for _ in range(workers)]
    for item in items:
        await queue.put(item)
    for _ in tasks:
        await queue.put(None)
    await queue.join()
    await asyncio.gather(*tasks)
    return failures


async def process(item):
    await asyncio.sleep(0)
    if item in (3, 7, 11):
        raise ValueError(f"bad record {item}")


def test_unsupervised_pool_never_finishes():
    with pytest.raises(TimeoutError):  # three workers die; 14 items wait forever
        asyncio.run(asyncio.wait_for(run_pool(range(20), process, supervised=False), 0.5))


def test_supervised_pool_records_failures_and_finishes():
    failures = asyncio.run(asyncio.wait_for(run_pool(range(20), process), 1))
    assert [item for item, _ in failures] == [3, 7, 11]`,
      explanation:
        "Without supervision, three failing items kill all three workers and the pool never finishes; wait_for turns that hang into a failed test after 0.5 s. With supervision, each failure is recorded with its item and the worker carries on. In both versions task_done() is in a finally clause, so a failure still counts as handled for join().",
    },

    // 10. Batching
    {
      type: "text",
      content:
        "10. itertools.batched() edges and async batching. A Controlled Outcome for Every Message introduced batched(). The brief's test sizes are the ones that break batching code: 0, 1, 99, 100, and 101. batched() only takes ordinary iterables, so streams need a small async version.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from itertools import batched

import pytest


@pytest.mark.parametrize("size, batch_sizes", [
    (0, []), (1, [1]), (99, [99]), (100, [100]), (101, [100, 1]),
])
def test_batched_edges(size, batch_sizes):
    batches = list(batched(range(size), 100))
    assert [len(b) for b in batches] == batch_sizes
    assert [x for b in batches for x in b] == list(range(size))  # nothing lost


async def abatched(stream, n):
    """batched() for async iterables."""
    batch = []
    async for item in stream:
        batch.append(item)
        if len(batch) == n:
            yield tuple(batch)
            batch = []
    if batch:
        yield tuple(batch)  # the final partial batch


def test_async_batches():
    async def observations():
        for i in range(23):
            await asyncio.sleep(0)
            yield i

    async def collect():
        return [len(b) async for b in abatched(observations(), 5)]

    assert asyncio.run(collect()) == [5, 5, 5, 5, 3]`,
      explanation:
        "The parametrized test checks both the batch sizes and that every item appears once, in order. abatched() collects from an async iterator and yields the final partial batch; forgetting that last yield is the classic bug, and the 23-item test catches it.",
    },

    // 11. shield
    {
      type: "text",
      content:
        "11. shield() and a strong reference (recap). The Success Nobody Heard About covered shield(): the caller can be cancelled while the inner task keeps running. The detail the brief adds is that the event loop holds tasks only weakly, so a shielded task nobody references can be garbage-collected mid-flight. Keep it in a set until it finishes.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest

background = set()  # strong references: the loop keeps only weak ones to tasks


def test_caller_cancelled_while_audit_write_finishes():
    async def scenario():
        db_free, saved = asyncio.Event(), []

        async def persist_audit_record(record):
            await db_free.wait()
            saved.append(record)

        async def process_request(record):
            task = asyncio.create_task(persist_audit_record(record))
            background.add(task)
            task.add_done_callback(background.discard)
            await asyncio.shield(task)

        caller = asyncio.create_task(process_request("audit-7"))
        await asyncio.sleep(0)
        caller.cancel()  # the HTTP client disconnected
        with pytest.raises(asyncio.CancelledError):
            await caller
        assert len(background) == 1  # still running, and still referenced

        db_free.set()
        await asyncio.wait_for(asyncio.gather(*background), timeout=1)
        return saved

    assert asyncio.run(scenario()) == ["audit-7"]`,
      explanation:
        "The client disconnects while the audit write waits for the database. The caller gets CancelledError, the task is still in the background set, and it finishes when the database frees up. The done callback removes it so the set does not grow forever. This survives a cancelled request, not a crashed process: for that, use an outbox or a durable queue.",
    },

    // Lab
    {
      type: "text",
      content:
        "15-MINUTE LAB: The Overloaded Outpost, a graded challenge in the Proving Grounds. Build an Outpost job processor with a bounded queue of 5, exactly 2 workers, a per-job time limit, and an injected clock. submit() never waits: it accepts the job or rejects it when the queue is full or shutdown has begun. Public tests: five jobs all complete, excess submissions are rejected while workers are blocked, no more than two jobs run at once, a slow job times out and a failing job is recorded without stopping the workers, and shutdown waits for accepted work, refuses new work, and leaves no tasks running. A hidden test checks the oldest-queued-age metric.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus (not graded): put the Outpost behind a FastAPI endpoint that returns 202 for accepted jobs and 503 with Retry-After when submit() returns False. Then add the batch API from section 2 in front of it, returning one outcome per record.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: Your FastAPI service has a bounded queue and three background workers, and requests arrive faster than they can be processed. What should happen when the queue fills? Admission control, not an ever-growing queue: return 503 (or 429 if one client is over its quota), with Retry-After, and make sure a rejected request has no side effects. Tell the client clearly whether its work was accepted, because that decides whether retrying is safe. Monitor queue depth, queue age, processing latency, and the rejection rate, and test sustained overload, worker crashes, and graceful shutdown. Remember that an in-memory queue is not durable: if the work must survive a crash, persist it before acknowledging it.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Capacity is a contract, not an aspiration. Know how much work you can safely accept, say so when it is exhausted, keep accepted work distinct from completed work, and never let one failed record become a failed pipeline.",
    },
  ],
  simulationId: "sim-overloaded-outpost-01",
  quizId: "quiz-overloaded-outpost-01",
  codingChallengeId: "challenge-overloaded-outpost",
  tags: [
    "backpressure",
    "batch-apis",
    "admission-control",
    "consumer-lag",
    "worker-pools",
    "asyncio",
    "pytest",
  ],
  published: true,
  version: 1,
});
