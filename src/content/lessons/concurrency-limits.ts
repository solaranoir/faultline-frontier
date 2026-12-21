import { LessonSchema } from "../../schemas/lesson";

/** Issue 325: the semaphore section of Out of Time, expanded into a lesson. */
export const concurrencyLimitsLesson = LessonSchema.parse({
  id: "lesson-concurrency-limits",
  slug: "concurrency-limits",
  title: "Hold Your Horses: Concurrency Limits",
  summary:
    "The assay office's database handles three queries at once, and the forge sent it thirty. Share one semaphore per dependency, keep permits safe through failure and cancellation, place timeouts deliberately, and test the limit with explicit signals instead of scheduler luck.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-concurrency-limits",
  estimatedMinutes: 30,
  learningObjectives: [
    "Share one asyncio.Semaphore per limited dependency and explain why a per-call semaphore limits nothing",
    "Acquire and release permits so they come back after success, failure and cancellation",
    "Relate concurrency, latency and throughput, and tell concurrency limits apart from rate limits, bounded queues and backpressure",
    "Decide whether a timeout should include the time spent waiting for a permit",
    "Test a concurrency limit deterministically with explicit synchronization",
  ],
  prerequisites: ["async/await fundamentals", "Basic pytest usage", "Out of Time: Racing the Deadline"],
  content: [
    {
      type: "text",
      content:
        "The assay office at the forge keeps its records in a database that can serve three queries at a time; a fourth has to wait for a connection, and the pool gives up after a short wait. On payday thirty prospectors bring ore at once, and the office handler starts one task per prospector with asyncio.gather(). The expected behaviour is a short queue: three assays at a time, everyone served within seconds. The actual behaviour: thirty queries arrive together, twenty-seven of them time out waiting for a connection, and the prospectors see errors even though the database itself never failed. Async code makes starting work cheap. It doesn't make the dependency any bigger.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def assay_all(samples, run_assay):
    # Thirty samples means thirty queries in flight at once.
    return await asyncio.gather(*(run_assay(sample) for sample in samples))`,
      explanation:
        "Illustrative. gather() starts every coroutine immediately. Nothing here knows the database can only take three at a time.",
    },
    {
      type: "text",
      content:
        "1. One semaphore per dependency, shared. asyncio.Semaphore(n) holds n permits. A task takes one before it enters the protected section and gives it back when it leaves, so at most n tasks are inside at once. The limit belongs to the dependency, not to a call: create one semaphore for the assay database and share it with every caller that uses that database. A semaphore created inside the function that uses it is a new semaphore on every call, so each call gets its own permits and the limit does nothing.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

active = peak = 0

async def query(semaphore):
    global active, peak
    async with semaphore:
        active += 1
        peak = max(peak, active)
        await asyncio.sleep(0.01)  # the database call
        active -= 1

async def per_call():
    await query(asyncio.Semaphore(3))  # a fresh semaphore each time: no limit

ASSAY_DB = asyncio.Semaphore(3)  # one, shared by every caller

async def shared():
    await query(ASSAY_DB)

async def main():
    global peak
    await asyncio.gather(*(per_call() for _ in range(30)))
    print("per-call semaphore, peak:", peak)  # 30
    peak = 0
    await asyncio.gather(*(shared() for _ in range(30)))
    print("shared semaphore, peak:", peak)  # 3

asyncio.run(main())`,
      explanation:
        "Executable. Both versions use Semaphore(3), but only the shared one limits anything. Creating an asyncio.Semaphore outside a running event loop is fine in Python 3.10 and later.",
    },
    {
      type: "text",
      content:
        "2. Permits, the protected section and the queue. async with semaphore: takes a permit on entry and gives it back on exit, however the block ends: normally, by an exception, or by cancellation. Keep only the limited call inside the block. Work that doesn't touch the dependency (parsing, logging, calling other services) should happen outside it, or it holds a permit that another task needs. Tasks that find no permit free wait in a queue, and that waiting is real latency the caller experiences. A long queue is a sign the limit is doing its job, and also a signal to watch: if it keeps growing, work is arriving faster than the dependency can take it.",
    },
    {
      type: "text",
      content:
        "3. Concurrency is not throughput, and a limit is not a rate limit. Throughput is roughly concurrency divided by latency (Little's law): three permits and 10 ms queries allow about 300 queries per second; if queries slow to 100 ms, the same three permits allow 30. A semaphore caps how much is in flight at once. It doesn't cap requests per second: that is a rate limiter's job (for example a token bucket), and you need one when a dependency's contract is \"100 requests per minute\". Two neighbours are different again. A bounded queue caps how much work may wait, and rejects the rest. Backpressure is the signal that pushes back on the producer when the consumer can't keep up (Accepting Work Isn't Finishing It covers it). Production systems often combine all of them.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "A semaphore limits concurrent operations, not requests per second. Five permits with 10 ms calls is still about 500 calls per second.",
    },
    {
      type: "text",
      content:
        "4. Where the timeout goes. A timeout can wrap only the dependency call, or the wait for a permit as well. They mean different things. A timeout inside the semaphore says \"the database must answer within 200 ms\", and protects the permit from a stuck query. A timeout around the acquire too says \"the caller waits at most this long in total\", which is what a request deadline needs, because time spent queueing is time the user spends waiting. Often you want both: a per-call timeout inside, and the request's remaining budget around the whole thing.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

ASSAY_DB = asyncio.Semaphore(3)

async def run_assay(sample, query, *, remaining: float, per_query: float = 0.2):
    # Outer: the caller's remaining budget, including time spent queueing.
    async with asyncio.timeout(remaining):
        async with ASSAY_DB:
            # Inner: the database itself must answer promptly.
            async with asyncio.timeout(per_query):
                return await query(sample)`,
      explanation:
        "Illustrative. If the queue is long, the outer timeout fires while waiting and no permit is taken; if the query hangs, the inner timeout fires and the permit is given back. Either way the permit is released, because async with handles cancellation.",
    },
    {
      type: "text",
      content:
        "5. Exception-safe accounting. Limits are usually paired with counters: how many calls are active, how many are waiting, the peak. Those counters are only trustworthy if they come back down on every path. Increment, then decrement in a finally, so a failing query or a cancelled task doesn't leave active stuck at 3 forever. The same goes for anything you acquire by hand: if you call semaphore.acquire() yourself, release it in a finally, and remember that a task can be cancelled while it is still waiting in the queue.",
    },
    {
      type: "text",
      content:
        "6. Testing a limit with explicit synchronization. The original test for this idea started ten tasks, called await asyncio.sleep(0) once, and assumed every task had reached the semaphore. That relies on how the scheduler happens to order tasks, not on anything the test controls. Instead, give each fake operation two events: entered, which it sets when it starts, and release, which it waits for. The test waits for exactly the entered events it expects, gives the loop plenty of turns to show nothing else starts, then releases one operation and waits for exactly one more to enter. Test the failure paths the same way: after an operation raises or is cancelled, with a limit of 1, the next operation must still get in.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest


class Held:
    def __init__(self):
        self.entered = asyncio.Event()
        self.release = asyncio.Event()
        self.started = False

    async def __call__(self, semaphore):
        async with semaphore:
            self.started = True
            self.entered.set()
            await self.release.wait()


async def let_others_run():
    for _ in range(50):
        await asyncio.sleep(0)


async def scenario():
    semaphore = asyncio.Semaphore(2)
    ops = [Held() for _ in range(4)]
    tasks = [asyncio.create_task(op(semaphore)) for op in ops]
    await asyncio.wait_for(ops[0].entered.wait(), 1)
    await asyncio.wait_for(ops[1].entered.wait(), 1)
    await let_others_run()
    assert [op.started for op in ops] == [True, True, False, False]

    tasks[0].cancel()  # cancellation must give the permit back
    with pytest.raises(asyncio.CancelledError):
        await tasks[0]
    await asyncio.wait_for(ops[2].entered.wait(), 1)

    for op in ops:
        op.release.set()
    await asyncio.gather(*tasks[1:])


def test_limit_holds_and_permits_return():
    asyncio.run(scenario())`,
      explanation:
        "Executable with pytest. Every wait has a bound, so a leaked permit fails the test in a second instead of hanging it. The test never sleeps for real and never depends on how many turns the scheduler takes to start a task.",
    },
    {
      type: "text",
      content:
        "7. The Proving Grounds. Build ConcurrencyLimit: one shared semaphore plus active, waiting and peak counters, with a run() method that returns each operation's result and gives every permit back after success, failure, cancellation while running, and cancellation while still queued. The tests use held operations and explicit signals, as in section 6.",
    },
    {
      type: "text",
      content:
        "8. Debrief. A concurrency limit protects a dependency from more simultaneous work than it can handle. Share one semaphore per dependency, keep only the limited call inside it, let async with return permits on every path, and decide whether your timeout includes the queue. It is not a rate limiter, and it is not backpressure on its own. Next, Word Travels Slow turns from how much work runs to what a reader can see after a write.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "PRINCIPLE: Concurrency is not capacity. Your service can juggle a thousand tasks and still overwhelm a database that handles twenty, so decide how much work enters each dependency, and make sure every permit comes back.",
    },
  ],
  simulationId: "sim-concurrency-limits",
  quizId: "quiz-concurrency-limits",
  tags: ["concurrency", "semaphore", "rate-limiting", "backpressure", "asyncio", "pytest"],
  published: true,
  version: 1,
});
