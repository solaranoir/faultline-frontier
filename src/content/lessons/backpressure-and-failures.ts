import { LessonSchema } from "../../schemas/lesson";

/**
 * Daily Engineering Brief, Edition 3 (October 18, 2026). Issue #12.
 * Issue 322 split its topics into four lessons; this module is now the
 * cumulative lab that combines them. Same id and slug, so progress carries over.
 */
export const backpressureAndFailuresLesson = LessonSchema.parse({
  id: "lesson-backpressure-and-failures-01",
  slug: "backpressure-and-failures",
  title: "Accepting Work Isn't Finishing It: The Signal Processing Pipeline",
  summary:
    "Build the relay's whole pipeline: a stream of twenty radio observations, a queue of five, two workers, failures along the way, and an account of every observation at the end. Bounded admission, concurrent processing, expected failures, exact accounting and a clean shutdown, in one engineering lab.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-signal-pipeline",
  estimatedMinutes: 45,
  learningObjectives: [
    "Assemble a producer, a bounded queue and a pool of workers into one pipeline",
    "Define the states an observation passes through, and the invariants that hold at every moment",
    "Set explicit policies for processing errors, unexpected failures, source interruption, cancellation and shutdown",
    "Distinguish completion order from arrival order",
    "Test queue capacity, producer blocking, worker cleanup and exactly-once accounting",
  ],
  prerequisites: [
    "The Bottleneck Trail: Backpressure and Bounded Queues",
    "No Taking It Back: Cancellation, Commit, and Rollback",
    "When the Posse Falls Apart: ExceptionGroup and except*",
    "Signals on the Wind: Async Iterators and Streaming",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: A service that can accept 1,000 events per second but finish only 600 is not healthy; it is failing slowly. The relay station's radio pipeline has to accept observations no faster than it can process them, keep going when individual observations are corrupt, and at the end say exactly what happened to every one. This lab puts together the four lessons before it: the bounded queue and workers from The Bottleneck Trail, the stream from Signals on the Wind, and the failure handling from No Taking It Back and When the Posse Falls Apart.",
    },
    {
      type: "text",
      content:
        "45-MINUTE LAB: Build the signal processing pipeline. (1) Read twenty radio observations from an async generator. (2) Admit them through an asyncio.Queue(maxsize=5), so the producer waits when the queue is full. (3) Process them with two concurrent workers. (4) Let some observations fail processing, intermittently. (5) Record which succeeded and which failed. (6) Prove that every observation is accounted for exactly once, and that nothing is left running afterwards. The optional Proving Grounds grades exactly this.",
    },
    {
      type: "text",
      content:
        "1. The architecture. Source: an async generator yielding observations, pulled one at a time. Producer: a loop that takes each observation from the source and awaits queue.put(), which waits while five are already queued; that wait is the backpressure, and because the source is pull-based it is never read further ahead than the queue allows. Workers: two tasks that each loop forever, taking an observation, awaiting process(), recording the outcome and calling task_done(). Report: two lists of ids, succeeded and failed. Shutdown: when the source is exhausted, join() the queue, then cancel the workers and wait for them.",
    },
    {
      type: "code",
      language: "python",
      code: `# Illustrative. The signal processing pipeline.
#
#  observations()       producer             queue (maxsize 5)       workers (2)
#  async generator ──► async for ... ──put()──► [ · · · · · ] ──get()──► process() ─┬─► succeeded
#   (pulled one        waits here when                                              └─► failed
#    at a time)        the queue is full                         task_done() for each
#
#  shutdown: source exhausted → await queue.join() → cancel workers → gather them`,
      explanation:
        "Illustrative. Each arrow is a handoff with a limit: the producer pulls one observation at a time, the queue holds at most five, and at most two are in process() at once.",
    },
    {
      type: "text",
      content:
        '2. The states of an observation. Every observation is, at any moment, in exactly one state. Unread: still in the source. Held: read by the producer, waiting in put() for room. Queued: in the queue. Active: taken by a worker, inside process(). Succeeded or failed: outcome recorded. Accepted means read from the source, so held, queued, active and finished all count as accepted. Naming the states turns "every observation is accounted for" into arithmetic you can check while the pipeline runs, not only at the end.',
    },
    {
      type: "text",
      content:
        "3. Invariants and their assumptions. At every moment: read = held + queued + active + succeeded + failed; queued ≤ 5; active ≤ 2; held ≤ 1. So at most 5 + 2 + 1 = 8 observations have been read but not finished, which is what the bounded queue buys: memory and staleness are capped no matter how fast the source could go. After a normal run: sorted(succeeded + failed) == list(range(20)), with no id in both lists. These hold under stated assumptions: one producer; ids unique and 0 to 19; process() either returns or raises an Exception; task_done() is called exactly once per get(); and nobody else touches the queue. Break an assumption, such as a source that repeats an id, and the invariant needs restating, not just retesting.",
    },
    {
      type: "text",
      content:
        "4. Policies for when things go wrong. Write them down before writing code. An expected processing error (process() raises an Exception, such as a corrupt observation): record the id as failed and keep going. An unexpected failure that is not an Exception, such as KeyboardInterrupt, is not an observation problem: let it stop the pipeline. Source interruption (the radio link raises mid-stream): stop reading, finish every observation already accepted, stop the workers, then re-raise the source's error so the caller knows the run was incomplete; the report is still exact for everything that was read. Cancellation (the caller gives up): stop reading, cancel the workers, wait for them, and propagate; observations that were queued or active when it happened are neither succeeded nor failed, which is the honest answer, as in No Taking It Back. Shutdown: join() first, then cancel, then gather, on every path, with the source closed by aclosing().",
    },
    {
      type: "text",
      content:
        "5. Completion order is not arrival order. Observations enter the queue in id order, but two workers finish them in whatever order process() completes: a slow observation 3 can finish after a quick observation 4. Record each outcome when it completes, and compare outcomes as sets or sorted lists, never as sequences in arrival order. If the next stage needs arrival order, it must sort or buffer by id itself; the pipeline does not provide it, and adding workers makes the difference larger.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from collections.abc import AsyncIterator
from contextlib import aclosing

async def observations(count: int = 20) -> AsyncIterator[dict]:
    for n in range(count):
        await asyncio.sleep(0)                      # waiting on the radio link
        yield {"id": n, "signal_db": -60 - n}

async def process(observation: dict) -> None:
    for _ in range(observation["id"] % 3):          # some take longer
        await asyncio.sleep(0)
    if observation["id"] % 7 == 3:
        raise ValueError(f"observation {observation['id']} is corrupt")

async def run_pipeline(source, process, *, workers=2, capacity=5):
    queue: asyncio.Queue[dict] = asyncio.Queue(maxsize=capacity)
    succeeded: list[int] = []
    failed: list[int] = []

    async def worker() -> None:
        while True:
            observation = await queue.get()
            try:
                await process(observation)
            except Exception:
                failed.append(observation["id"])     # expected: record, carry on
            else:
                succeeded.append(observation["id"])
            finally:
                queue.task_done()

    tasks = [asyncio.create_task(worker()) for _ in range(workers)]
    try:
        try:
            async with aclosing(source) as stream:
                async for observation in stream:
                    await queue.put(observation)     # backpressure
        except Exception:
            await queue.join()                       # source failed: finish what was accepted
            raise
        await queue.join()
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
    return succeeded, failed

async def main():
    succeeded, failed = await run_pipeline(observations(), process)
    print("succeeded", succeeded)
    print("failed   ", failed)
    assert sorted(succeeded + failed) == list(range(20))
    assert not set(succeeded) & set(failed)
    print("accounted for:", len(succeeded) + len(failed), "leftover tasks:", len(asyncio.all_tasks()) - 1)

asyncio.run(main())`,
      explanation:
        "Executable. A complete pipeline: run it and the succeeded list is not in id order, because the workers finish out of order, while the accounting invariant still holds and no worker task is left. The Proving Grounds version takes a Report object instead of returning lists, so that its tests can inspect the outcome when the source fails.",
    },
    {
      type: "text",
      content:
        "6. The tests that matter. Four properties are central, and each needs a test that creates the condition rather than hoping for it. Queue capacity and producer blocking: hold both workers inside process() with an Event, let the event loop run, and count how many observations the source has yielded. With a capacity of 5 and 2 workers the answer must be exactly 8: two active, five queued and one held in put(). More means the queue is unbounded; the original lab's suggestion to check qsize() after each put never observed a wait at all. Worker cleanup: after the pipeline returns, no task other than the test's own may be unfinished. Accounting: every id exactly once, in a run with failures. And the failure policies: a source that raises after seven observations still yields an exact report for those seven, and cancellation leaves no task behind and the source closed.",
    },
    {
      type: "code",
      language: "python",
      code: `async def test_queue_is_bounded_and_producer_blocks():
    read = 0
    gate = asyncio.Event()

    async def counted(count=20):
        nonlocal read
        for n in range(count):
            await asyncio.sleep(0)
            read += 1
            yield {"id": n}

    async def held(observation):
        await gate.wait()                   # both workers stay busy

    pipeline = asyncio.create_task(run_pipeline(counted(), held))
    for _ in range(50):
        await asyncio.sleep(0)              # let everything that can run, run
    assert read == 2 + 5 + 1                # active + queued + held in put()

    gate.set()
    succeeded, failed = await asyncio.wait_for(pipeline, 2)
    assert sorted(succeeded) == list(range(20)) and failed == []
    assert [t for t in asyncio.all_tasks() if t is not asyncio.current_task()] == []

asyncio.run(test_queue_is_bounded_and_producer_blocks())`,
      explanation:
        "Executable, appended to the pipeline above. The count of observations read is the observable proof of backpressure. Change maxsize=capacity to an unbounded asyncio.Queue() and this test fails with 20 read.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Optional extension: put a circuit breaker in front of the simulated database so that, after three consecutive failures, workers record observations as failed without calling it. The RecoveringBreaker from Circuit Breaker Recovery was written for one caller at a time: with two workers it can let both through in half-open, so it is not safe here as it stands. Make admission to half-open atomic first; The Half-Open Stampede shows how, with no await between checking and claiming the probe.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: How do rate limiting, concurrency limiting, backpressure, and circuit breakers differ? Rate limiting controls how often requests arrive or are accepted (a token bucket). Concurrency limiting controls how many operations run at once (a semaphore, or a fixed number of workers). Backpressure controls how producers respond to limited downstream capacity (a bounded queue). A circuit breaker decides whether requests should reach an unhealthy dependency at all (a state machine). Together they protect a system from overload and cascading failure.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A system's ability to accept work is not the same as its ability to finish work. Reliable architectures account for both.",
    },
  ],
  simulationId: "sim-backpressure-and-failures-01",
  quizId: "quiz-backpressure-and-failures-01",
  tags: [
    "backpressure",
    "asyncio-queue",
    "async-iterators",
    "worker-shutdown",
    "accounting",
    "pytest",
  ],
  published: true,
  version: 2,
});
