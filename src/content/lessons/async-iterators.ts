import { LessonSchema } from "../../schemas/lesson";

/** Issue 322: the async-iterator section of Accepting Work Isn't Finishing It, expanded. */
export const asyncIteratorsLesson = LessonSchema.parse({
  id: "lesson-async-iterators",
  slug: "async-iterators",
  title: "Signals on the Wind: Async Iterators and Streaming",
  summary:
    "The relay's radio link delivers observations one page at a time and sometimes drops mid-stream. Stream them with async generators, consume them as they arrive, stop early without leaking the link, and pick up from a checkpoint after a reconnect without counting anything twice.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-async-iterators",
  estimatedMinutes: 30,
  learningObjectives: [
    "Distinguish a coroutine, a generator and an async generator, and consume a stream with async for",
    "Explain pull-based iteration: a generator runs only when its consumer asks for the next value",
    "Describe what asyncio.sleep(0) actually does, and what it does not",
    "Keep what arrived before a mid-stream failure, and close streams on early exit with aclosing() and try/finally",
    "Resume a dropped stream from a checkpoint and discard duplicates a reconnect delivers",
  ],
  prerequisites: [
    "async/await fundamentals",
    "Basic pytest usage",
    "The Bottleneck Trail: Backpressure and Bounded Queues",
  ],
  content: [
    {
      type: "text",
      content:
        "The relay station listens to field stations over a radio link. Observations arrive in pages of a few at a time, for as long as the link stays up. The old collector downloaded everything into a list before processing any of it, so nothing was processed until the whole night's traffic had arrived, and when the link dropped at 3 a.m. the collector raised and threw the list away, with four hours of good observations in it. Data that arrives over time should be handled as it arrives. Python's tool for that is the async iterator.",
    },
    {
      type: "text",
      content:
        "1. Coroutines, generators and async generators. A coroutine (async def with no yield) runs to completion and returns one value; you await it. A generator (def with yield) produces many values, one per next(), but cannot await between them. An async generator (async def with yield) does both: it awaits whatever it needs, such as the next page from the link, and yields values one at a time. You consume it with async for, or one step at a time with await anext(stream). Calling an async generator function runs none of its body: it returns a generator object that starts when the first value is requested.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import inspect

async def latest_reading():          # coroutine: one value
    await asyncio.sleep(0)
    return 42

def readings():                      # generator: many values, no await
    yield from (40, 41, 42)

async def stream_readings():         # async generator: many values, awaits
    for value in (40, 41, 42):
        await asyncio.sleep(0)       # stands in for waiting on the link
        yield value

print(inspect.iscoroutinefunction(latest_reading), inspect.isgeneratorfunction(readings),
      inspect.isasyncgenfunction(stream_readings))

async def main():
    print(await latest_reading())
    print(list(readings()))
    print([value async for value in stream_readings()])

asyncio.run(main())
# True True True
# 42
# [40, 41, 42]
# [40, 41, 42]`,
      explanation:
        "Executable. Each form is consumed in its own way: await for a coroutine, a for loop or list() for a generator, async for (here an async comprehension) for an async generator.",
    },
    {
      type: "text",
      content:
        "2. Pull-based, incremental consumption. An async generator does nothing until its consumer asks for a value, and it pauses at each yield until the consumer asks for the next. That makes the consumer the pace-setter: a generator reading a paged link fetches the next page only when the consumer has used up the last one, so a slow consumer never has more than one page in memory, and the generator never runs ahead. Processing starts with the first record, not after the last.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

log = []

async def observations():
    for page in range(3):
        log.append(f"fetch page {page}")
        await asyncio.sleep(0)                # the radio link
        for n in range(2):
            yield {"id": page * 2 + n}

async def main():
    async for observation in observations():
        log.append(f"process {observation['id']}")
        if observation["id"] == 2:
            break
    print("\\n".join(log))

asyncio.run(main())
# fetch page 0
# process 0
# process 1
# fetch page 1
# process 2`,
      explanation:
        "Executable. Page 1 was fetched only after records 0 and 1 had been processed, and page 2 was never fetched, because the consumer stopped asking. That is pull-based iteration.",
    },
    {
      type: "text",
      content:
        "3. What asyncio.sleep(0) actually does. The original version of this lesson used await asyncio.sleep(0) inside its generator without saying why. sleep(0) suspends the current task for exactly one trip through the event loop: every other task that is ready to run gets one step, then this task continues. It does not wait for any amount of time, it does not wait for other tasks to finish, and it is not needed to make a generator stream. Generators stream because of yield. In examples, sleep(0) stands in for a real await such as reading from a socket; in real code you rarely need it, except to let other tasks run during a long stretch of CPU-only work.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

order = []

async def chatty(name):
    for step in range(2):
        order.append(f"{name}{step}")
        await asyncio.sleep(0)       # let the other task take a step

async def main():
    await asyncio.gather(chatty("A"), chatty("B"))
    print(order)

asyncio.run(main())
# ['A0', 'B0', 'A1', 'B1']`,
      explanation:
        "Executable. Each sleep(0) handed the turn to the other ready task for one step, so the two interleaved. Without the await, A would finish both steps before B started.",
    },
    {
      type: "text",
      content:
        "4. Partial delivery and midway failure. A stream can fail after delivering part of its data: the link drops on page 3. The exception is raised inside the async for at the point of failure, and the consumer has already processed everything before it. That is the advantage of streaming over download-then-process: the work done so far is kept, and a later reconnect only needs to cover the rest. A test should check both halves: the order of what arrived, and what the consumer kept when the stream broke.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from collections.abc import AsyncIterator

import pytest

async def stream_events(fail_at: int | None = None) -> AsyncIterator[int]:
    for event_id in range(5):
        await asyncio.sleep(0)
        if event_id == fail_at:
            raise ConnectionError("stream dropped")
        yield event_id

async def test_stream_order_and_midway_failure():
    assert [e async for e in stream_events()] == [0, 1, 2, 3, 4]

    seen = []
    with pytest.raises(ConnectionError):
        async for event in stream_events(fail_at=3):
            seen.append(event)
    assert seen == [0, 1, 2]   # the consumer kept what arrived before the failure`,
      explanation:
        "Executable under pytest with pytest-asyncio (or asyncio.run() on the test). Kept from the original lesson: it checks the order and the partial delivery in one test, against a fake stream, with no real radio link.",
    },
    {
      type: "text",
      content:
        "5. Early termination and cleanup. A generator that holds a resource, such as an open connection, must release it on every exit, so put the release in try/finally around the loop. Finishing normally and failing both run the finally at once. Stopping early is the trap: break leaves the async generator suspended at its yield, and its finally runs only when something closes it. Python closes it eventually: asyncio's shutdown, or garbage collection, schedules aclose(). But eventually can be much later, and in the meantime the connection is held open. contextlib.aclosing() closes the generator as soon as its async with block exits, however it exits.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextlib import aclosing

events = []

async def link():
    events.append("open")
    try:
        for n in range(100):
            await asyncio.sleep(0)
            yield n
    finally:
        events.append("closed")

async def main():
    stream = link()
    async for n in stream:
        if n == 2:
            break
    print("after break:", events)              # still open
    await stream.aclose()
    print("after aclose:", events)

    events.clear()
    async with aclosing(link()) as stream:
        async for n in stream:
            if n == 2:
                break
    print("with aclosing:", events)            # closed when the block exits

asyncio.run(main())
# after break: ['open']
# after aclose: ['open', 'closed']
# with aclosing: ['open', 'closed']`,
      explanation:
        "Executable. After break the link is still open: the finally has not run. aclosing() runs it as soon as the block exits, whether by break, return, exception or cancellation. Use it whenever you might stop consuming a stream that holds a resource.",
    },
    {
      type: "text",
      content:
        '6. Reconnecting: checkpoints and duplicates. When a stream drops, reconnect and continue, but continue from where? Keep a checkpoint: the position after the last record you fully handled, such as "next id is 7", and ask the source to start there. Advance it only after a record is handled, never when it is merely received. Many sources deliver at least once: after a reconnect they may resend records from before your checkpoint. So the consumer must discard anything below the checkpoint, or process records idempotently, otherwise a reconnect counts the same observation twice. And bound the retries: a link that keeps dropping should eventually surface as an error, not loop forever.',
    },
    {
      type: "code",
      language: "python",
      code: `# Illustrative. A stream that survives dropped links.
from contextlib import aclosing

async def follow(station, *, reconnects: int):
    checkpoint, failures = 0, 0
    while True:
        try:
            async with aclosing(readings(station, start=checkpoint)) as records:
                async for record in records:
                    if record["id"] < checkpoint:
                        continue                    # resent after a reconnect
                    checkpoint = record["id"] + 1   # advance after handing it on
                    yield record
            return                                  # the stream finished
        except ConnectionError:
            failures += 1
            if failures > reconnects:
                raise                               # give up, loudly`,
      explanation:
        "Illustrative: readings() is the paged generator you write in the Proving Grounds. Here the checkpoint lives in memory; a real consumer stores it durably, in the same transaction as its results if it can, so a restart does not reprocess or skip records.",
    },
    {
      type: "text",
      content:
        "7. Testing streams without infrastructure. None of this needs a real radio link, broker or socket. A fake station is a class with a connect() that returns an object whose next_page() returns lists of records, plus switches to fail a chosen page or resend records after a reconnect, and counters for pages fetched and connections open. With it a test can assert ordering, partial delivery, that only one page was fetched for one record (pull-based), that the connection is closed right after an early stop (checked before the event loop shuts down, which would close it anyway), and that a resumed stream delivers each record exactly once.",
    },
    {
      type: "text",
      content:
        "8. Debrief. Use an async generator for data that arrives over time: it awaits between values, yields them one at a time, and runs only as fast as its consumer pulls. sleep(0) yields one turn to the event loop and nothing more. A mid-stream failure keeps everything already delivered. Close streams that hold resources with try/finally inside and aclosing() outside, because break alone does not. Resume from a checkpoint, discard duplicates, and bound the retries. The Signal Processing Pipeline joins this stream to the bounded queue and the workers from The Bottleneck Trail.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "PRINCIPLE: Process data as it arrives, keep what you have when the link drops, and always know where to pick up again.",
    },
  ],
  simulationId: "sim-async-iterators",
  quizId: "quiz-async-iterators",
  tags: [
    "async-iterators",
    "async-generators",
    "aclosing",
    "streaming",
    "checkpoints",
  ],
  published: true,
  version: 1,
});
