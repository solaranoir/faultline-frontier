import { LessonSchema } from "../../schemas/lesson";

/** Issue 322: the backpressure and asyncio.Queue sections of Accepting Work Isn't Finishing It, merged and expanded. */
export const backpressureAndQueuesLesson = LessonSchema.parse({
  id: "lesson-backpressure-and-queues",
  slug: "backpressure-and-queues",
  title: "The Bottleneck Trail: Backpressure and Bounded Queues",
  summary:
    "The spot feed delivers 1,000 radio spots a second and the database writer stores 600. Work out what that gap does to a queue, choose between blocking, rejecting, throttling, dropping and buffering, and run an asyncio.Queue with honest accounting, supervised workers and a clean shutdown.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-backpressure-and-queues",
  estimatedMinutes: 35,
  learningObjectives: [
    "Calculate how fast a queue grows and how stale its oldest item gets when producers outrun consumers",
    "Choose between blocking, rejecting, throttling, dropping and buffering for a given kind of work",
    "Distinguish queue capacity (waiting work) from worker concurrency (active work)",
    "Account for queued work with task_done(), join() and the unfinished-task count, including failed items",
    "Supervise workers and shut them down cleanly, and test that a full queue really blocks the producer",
  ],
  prerequisites: [
    "async/await fundamentals",
    "Basic pytest usage",
    "Hold Your Horses: Concurrency Limits",
  ],
  content: [
    {
      type: "text",
      content:
        "The relay station's spot feed receives 1,000 radio spots per second. The database writer behind it stores 600. Nothing fails: every spot is accepted, every insert succeeds, and the dashboard is green. A minute later the in-memory queue holds 24,000 spots, the newest one will not be stored for 40 seconds, and memory keeps climbing until the process is killed and every queued spot is lost at once. A service that accepts work faster than it finishes it is not healthy. It is failing slowly.",
    },
    {
      type: "text",
      content:
        "1. Do the overload arithmetic first. When work arrives at rate λ and is finished at rate μ, a queue between them grows by λ − μ per second whenever λ > μ. Here that is 1,000 − 600 = 400 spots per second: 24,000 after a minute, 1.44 million after an hour. The wait for a newly queued item is the backlog divided by the service rate, so after a minute a new spot waits 24,000 / 600 = 40 seconds, and that wait keeps growing as long as the overload lasts. No queue size fixes a sustained λ > μ. A queue only helps when the excess is temporary, and then its size has to cover the burst: a 5-second burst at 1,000/s needs room for 5 × 400 = 2,000 extra items.",
    },
    {
      type: "code",
      language: "python",
      code: `INCOMING, STORED = 1_000, 600   # spots per second

print(" second  backlog  wait for a new spot")
for second in (1, 10, 30, 60):
    backlog = (INCOMING - STORED) * second
    wait = backlog / STORED
    bar = "#" * (backlog // 1_000)
    print(f"{second:7}  {backlog:7,}  {wait:5.1f} s  {bar}")
#  second  backlog  wait for a new spot
#       1      400    0.7 s
#      10    4,000    6.7 s  ####
#      30   12,000   20.0 s  ############
#      60   24,000   40.0 s  ########################`,
      explanation:
        "Executable. The backlog grows in a straight line and so does the wait: the bar is the queue-growth diagram. Run the numbers for your own service before choosing a queue size; a bigger queue only changes when the process runs out of memory.",
    },
    {
      type: "text",
      content:
        "2. An unbounded queue postpones overload; it does not handle it. asyncio.Queue() with no maxsize accepts everything, so the producer never learns that the consumer is behind. The costs show up later and all at once: memory grows without limit, every queued item gets staler, and a crash or redeploy loses the whole backlog. Backpressure is the opposite design: the consumer's limit is pushed back to the producer, where something can be done about it.",
    },
    {
      type: "code",
      language: "python",
      code: `# Illustrative. Where the work is, with a bounded queue (capacity 5, 2 workers).
#
#   source ──► producer ──put()──► [ q q q q q ] ──get()──► worker 1 ──► store
#                 ▲                 capacity 5    ──get()──► worker 2 ──► store
#                 │                     │
#                 └── waits here while ─┘
#                     the queue is full
#
# Most items in the system at once: 5 queued + 2 being processed
# + 1 held by the producer, waiting in put().`,
      explanation:
        "Illustrative. The producer-consumer pipeline. The queue's capacity bounds waiting work; the number of workers bounds active work. Everything else waits upstream, where the producer can slow down, reject or shed.",
    },
    {
      type: "text",
      content:
        "3. Five responses to a full queue. Block: the producer waits in await queue.put() until there is room. Nothing is lost, and the source slows to the consumer's pace; right for work that must not be lost and a source that can wait, such as a file import. Reject: put_nowait() raises asyncio.QueueFull and the caller gets an immediate, explicit no (an HTTP 503 or 429) and can retry later; right for request/response traffic, where waiting would only time the caller out. Throttle: limit how fast the producer submits, with a token bucket, before it ever reaches the queue; right when you control the producer. Drop: discard items deliberately, newest or oldest, and count every drop; right only for data where a later value replaces an earlier one, such as a position report. Buffer: a larger queue, or one on disk, absorbs a burst; right only when the excess is temporary, because a buffer has the same arithmetic as section 1. Whatever you choose, make it visible: a rejection or a drop that nobody counts is data loss.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

def offer(queue: asyncio.Queue, item) -> bool:
    """Reject instead of waiting: True if admitted, False if the queue was full."""
    try:
        queue.put_nowait(item)
    except asyncio.QueueFull:
        return False
    return True

async def main():
    queue: asyncio.Queue[int] = asyncio.Queue(maxsize=3)
    admitted = [n for n in range(5) if offer(queue, n)]
    rejected = [n for n in range(5) if n not in admitted]
    print("admitted", admitted, "rejected", rejected, "queued", queue.qsize())

asyncio.run(main())
# admitted [0, 1, 2] rejected [3, 4] queued 3`,
      explanation:
        "Executable. put_nowait() never waits: on a full queue it raises QueueFull, and the caller turns that into an explicit rejection it can count and report. The Proving Grounds asks for this function.",
    },
    {
      type: "text",
      content:
        "4. Queue capacity is not worker concurrency. maxsize limits how much work waits; the number of worker tasks limits how much runs at once. They answer different questions. The worker count protects the downstream dependency (two workers means at most two inserts in flight, as a semaphore of 2 would in Hold Your Horses). The capacity bounds memory and latency: with 5 queued items and a combined service rate of 600 per second, a newly admitted item waits about 5 / 600 s, under 10 ms, before a worker takes it. Raising capacity never raises throughput; only more or faster workers do. And the most items inside the system at once is capacity + workers, plus one more if a producer holds an item while it waits in put().",
    },
    {
      type: "text",
      content:
        "5. The queue's lifecycle: put, get, task_done, join. asyncio.Queue keeps an unfinished-task count. put() adds one. get() removes the item but not the count: the item is now being handled, and join() still waits for it. task_done() subtracts one, and join() returns when the count reaches zero, meaning every item ever put has been handled. task_done() means the worker is finished with the item, not that processing succeeded, so it must run for a failed item too, or join() waits forever. Calling it more times than there were items raises ValueError.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def main():
    queue: asyncio.Queue[int] = asyncio.Queue()
    for item in range(3):
        queue.put_nowait(item)
    print("after 3 puts: size", queue.qsize(), "unfinished", queue._unfinished_tasks)

    queue.get_nowait()
    print("after 1 get: size", queue.qsize(), "unfinished", queue._unfinished_tasks)

    queue.task_done()
    queue.get_nowait(); queue.task_done()
    queue.get_nowait(); queue.task_done()
    await asyncio.wait_for(queue.join(), 1)   # returns at once: count is 0
    print("joined: unfinished", queue._unfinished_tasks)

    try:
        queue.task_done()
    except ValueError as error:
        print("one task_done() too many:", error)

asyncio.run(main())
# after 3 puts: size 3 unfinished 3
# after 1 get: size 2 unfinished 3
# joined: unfinished 0
# one task_done() too many: task_done() called too many times`,
      explanation:
        "Executable. qsize() counts waiting items; the unfinished count (a private attribute, printed here only to show it) also counts items a worker has taken but not finished. join() waits for the second number, not the first.",
    },
    {
      type: "text",
      content:
        "6. Workers: expected failures, supervision and shutdown. A worker loops forever: get an item, process it, record the outcome, call task_done() in a finally block. An expected failure, such as one malformed spot, is recorded and the worker moves on; one bad item must not stop the pipeline. Supervision is about the unexpected: if a worker dies from an exception nobody catches, its task ends quietly, nothing else notices, and join() waits forever for items nobody will take. Catch Exception per item, keep the worker tasks, and check them. Shutdown is three steps in order: await queue.join() so every accepted item is handled; cancel the workers, which are parked in get(); and await them, for example with gather(..., return_exceptions=True), so none outlives the pipeline. Python 3.13 adds Queue.shutdown() for this; the pattern here works on 3.11 and later.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def store(spot: int) -> None:
    await asyncio.sleep(0)
    if spot % 4 == 0:
        raise ValueError(f"spot {spot} has no callsign")

async def worker(queue: asyncio.Queue, stored: list, failed: list) -> None:
    while True:
        spot = await queue.get()
        try:
            await store(spot)
        except Exception:
            failed.append(spot)       # expected: record it and carry on
        else:
            stored.append(spot)
        finally:
            queue.task_done()         # handled, success or not

async def main():
    queue: asyncio.Queue[int] = asyncio.Queue(maxsize=5)
    stored, failed = [], []
    workers = [asyncio.create_task(worker(queue, stored, failed)) for _ in range(2)]
    try:
        for spot in range(10):
            await queue.put(spot)     # waits whenever 5 are queued
        await queue.join()            # every accepted spot handled
    finally:
        for task in workers:
            task.cancel()
        await asyncio.gather(*workers, return_exceptions=True)
    print("stored", sorted(stored), "failed", sorted(failed))
    print("workers done:", all(task.done() for task in workers))

asyncio.run(main())
# stored [1, 2, 3, 5, 6, 7, 9] failed [0, 4, 8]
# workers done: True`,
      explanation:
        "Executable. The finally around join() means the workers are stopped on every exit, including an exception or a cancellation of main(). Catching Exception, not BaseException, leaves cancellation alone, so the workers still stop when cancelled.",
    },
    {
      type: "text",
      content:
        "7. Test that the producer really blocks. The original version of this lesson's test recorded peak = max(peak, queue.qsize()) after each put and let the consumer call asyncio.sleep(0). It passes, but it never shows the producer waiting: it would pass with a queue that never filled. To test backpressure, create the condition and observe it. Fill the queue to capacity. Start a put() in a task. Let the event loop run, then assert that the task is not done: the producer is blocked. Take one item, let the loop run again, and assert the put() completed. No sleeps with real durations, no timing assumptions.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def run_ready_tasks():
    for _ in range(10):
        await asyncio.sleep(0)   # let every ready task take a step

async def test_full_queue_blocks_the_producer():
    queue: asyncio.Queue[int] = asyncio.Queue(maxsize=2)
    queue.put_nowait(1)
    queue.put_nowait(2)                       # now full

    producer = asyncio.create_task(queue.put(3))
    await run_ready_tasks()
    assert not producer.done()                # blocked: admission is waiting
    assert queue.qsize() == 2                 # capacity never exceeded

    assert queue.get_nowait() == 1            # make room
    await run_ready_tasks()
    assert producer.done()                    # the waiting put() completed
    assert [queue.get_nowait() for _ in range(2)] == [2, 3]

asyncio.run(test_full_queue_blocks_the_producer())`,
      explanation:
        "Executable. A test function that also runs under pytest-asyncio. It asserts the blocked state directly, before and after making room, so it fails if put() does not wait, if the queue overflows, or if the waiting item is lost.",
    },
    {
      type: "text",
      content:
        "8. Debrief. Do the arithmetic: a sustained gap between arrival and service rates grows any queue without limit, and a queue only absorbs bursts. Bound the queue, and pick a deliberate response to a full one: block, reject, throttle, drop or buffer, and count it. Size workers for the dependency and capacity for latency. Call task_done() for every item, record failures separately, supervise the workers, and shut down with join, cancel, gather. Test backpressure by creating a full queue and observing the producer wait. No Taking It Back looks at the work a pipeline has already started when someone gives up on it.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "PRINCIPLE: A queue does not create capacity; it only decides where the waiting happens. Bound it, and make the producer feel the limit.",
    },
  ],
  simulationId: "sim-backpressure-and-queues",
  quizId: "quiz-backpressure-and-queues",
  tags: [
    "backpressure",
    "bounded-queue",
    "asyncio-queue",
    "load-shedding",
    "worker-shutdown",
  ],
  published: true,
  version: 1,
});
