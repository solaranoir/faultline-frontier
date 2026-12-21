import { LessonSchema } from "../../schemas/lesson";

/** Issue 325: the deadline sections of Out of Time, expanded and corrected. */
export const requestDeadlinesLesson = LessonSchema.parse({
  id: "lesson-request-deadlines",
  slug: "request-deadlines",
  title: "Out of Time: Racing the Deadline",
  summary:
    "Every call had a sensible timeout, and the request still ran past the point anyone was waiting. Turn per-call timeouts into one deadline, spend it on a monotonic clock, stop retries that can't fit, and learn what cancellation and deadline headers can and can't stop.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-request-deadlines",
  estimatedMinutes: 30,
  learningObjectives: [
    "Distinguish a timeout (a duration for one operation) from a deadline (an absolute cutoff for the whole request)",
    "Measure deadlines on a monotonic clock and pass each call only the remaining budget",
    "Stop retrying when the remaining budget can no longer fit an attempt",
    "Explain what cancellation actually stops in asyncio, and when it takes effect",
    "Propagate a deadline across a service boundary, knowing the receiver must enforce it",
    "Test deadline behavior with fake clocks and dependencies that never answer",
  ],
  prerequisites: ["async/await fundamentals", "Basic pytest usage", "The Silent Relay"],
  content: [
    {
      type: "text",
      content:
        "The itinerary office at Fort Ledger answers GET /itinerary by asking three services in turn: Weather, Rail and the Stage line. Each call has a 1-second timeout, and the office promises riders an answer within 2 seconds. One dusty evening Weather takes 900 ms, Rail 950 ms and Stage 980 ms. No timeout fires, because every call finished inside its own second. The expected behaviour is an answer by 2,000 ms or a clear \"try again\". The actual behaviour: the rider's app gave up at 2,000 ms, and the office kept working until 2,830 ms, then sent a reply nobody received. Every timeout was reasonable; the request was not.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def itinerary(weather, rail, stage):
    # Each call gets a fresh second. Nothing limits the request as a whole.
    async with asyncio.timeout(1.0):
        forecast = await weather()
    async with asyncio.timeout(1.0):
        trains = await rail()
    async with asyncio.timeout(1.0):
        coaches = await stage()
    return forecast, trains, coaches`,
      explanation:
        "Illustrative. weather, rail and stage are async functions. Per-call timeouts protect each dependency from hanging forever, but three of them in sequence allow up to 3 seconds, which breaks a 2-second promise.",
    },
    {
      type: "text",
      content:
        "1. Timeouts vs deadlines. A timeout is a duration that limits one operation: \"wait at most 1 second for Rail\". A deadline is an absolute moment by which the whole request must be finished: \"answer by 18:04:02.000\". Timeouts add up across sequential calls and retries; a deadline doesn't, because every step spends from the same budget. Work out the deadline once, when the request arrives, and give each call the smaller of its own timeout and the time remaining.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def itinerary(weather, rail, stage, budget: float = 2.0):
    loop = asyncio.get_running_loop()
    deadline = loop.time() + budget  # one absolute cutoff for the request

    results = []
    for call in (weather, rail, stage):
        remaining = deadline - loop.time()
        # The smaller limit wins: the call's own timeout or what is left.
        async with asyncio.timeout(min(1.0, max(remaining, 0))):
            results.append(await call())
    return results


async def slow(seconds, value):
    await asyncio.sleep(seconds)
    return value

async def main():
    try:
        await itinerary(
            lambda: slow(0.09, "sun"), lambda: slow(0.095, "on time"), lambda: slow(0.098, "full"),
            budget=0.2,
        )
    except TimeoutError:
        print("504: the 200 ms budget ran out during the third call")

asyncio.run(main())`,
      explanation:
        "Executable. The demo scales the story down by ten: calls of 90, 95 and 98 ms against a 200 ms budget. After the first two calls only about 15 ms remain, so the third is cancelled when the budget runs out and TimeoutError reaches the handler, which a gateway would turn into 504 Gateway Timeout.",
    },
    {
      type: "text",
      content:
        "2. Measure on a monotonic clock. A deadline is only as reliable as the clock that measures it. time.time() is the wall clock: it can jump backwards or forwards when the machine synchronises its time, so a deadline measured with it can end early or never. time.monotonic() and the event loop's loop.time() only ever move forward, which is exactly what elapsed time needs. Use the wall clock for timestamps people read, and a monotonic clock for anything you subtract.",
    },
    {
      type: "text",
      content:
        "3. Remaining budgets and retry budgeting. A retry is just another call, so it spends from the same deadline. Before every attempt, look at what is left: if the deadline has passed, nobody is waiting for the result, and starting another attempt only adds load to a dependency that may already be struggling. If a little time is left but not enough for a useful attempt (say 5 ms for a call that never answers in under 50 ms), you can stop early too. When the budget is spent, report a timeout instead of trying again.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def call_with_retries(operation, *, budget: float, attempts: int = 3, per_try: float = 0.5):
    loop = asyncio.get_running_loop()
    deadline = loop.time() + budget
    for attempt in range(attempts):
        remaining = deadline - loop.time()
        if remaining <= 0:
            raise TimeoutError("budget spent; no attempt started")
        try:
            async with asyncio.timeout(min(per_try, remaining)):
                return await operation()
        except (ConnectionError, TimeoutError):
            if attempt == attempts - 1:
                raise


calls = 0

async def busy_relay():
    global calls
    calls += 1
    await asyncio.sleep(10)  # never answers in time

async def main():
    try:
        await call_with_retries(busy_relay, budget=0.12, attempts=5, per_try=0.05)
    except TimeoutError:
        print(f"gave up after {calls} attempts")  # 3: at 0, 50 and 100 ms

asyncio.run(main())`,
      explanation:
        "Executable. Five attempts are allowed, but the 120 ms budget fits only three: the third gets the 20 ms that remain, and no fourth attempt starts once the budget is gone. The attempt count is a ceiling, and the deadline is the real limit.",
    },
    {
      type: "text",
      content:
        "4. Timeout scopes and what cancellation really stops. async with asyncio.timeout(...) cancels the task running inside the block when time runs out, and turns that cancellation into TimeoutError outside the block. Cancellation is cooperative: asyncio raises CancelledError inside the task at its next await. It does not stop anything immediately. Code that never awaits (a long CPU loop) runs until it next awaits. Work handed to a thread with asyncio.to_thread() keeps running in that thread: the coroutine waiting for it is cancelled, but Python can't stop the thread. And code that catches CancelledError without re-raising it defeats the timeout entirely. A timeout ends the wait. It doesn't always end the work.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import threading
import time

finished = threading.Event()

def blocking_report():
    time.sleep(0.3)  # blocking work in a worker thread
    finished.set()

async def main():
    try:
        async with asyncio.timeout(0.1):
            await asyncio.to_thread(blocking_report)
    except TimeoutError:
        print("timed out; thread still running:", not finished.is_set())  # True
    await asyncio.sleep(0.4)
    print("thread finished anyway:", finished.is_set())  # True

asyncio.run(main())`,
      explanation:
        "Executable. The caller stops waiting after 100 ms, but the thread finishes its 300 ms of work regardless. If that work writes somewhere, the write still happens after the caller was told the request timed out.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Never swallow asyncio.CancelledError. If you need cleanup, use try/finally, or catch it, clean up and re-raise. A broad except BaseException: pass stops the task from ever noticing its deadline.",
    },
    {
      type: "text",
      content:
        "5. Propagating deadlines across services. Inside one process, a shared deadline is easy. Across a network, send the remaining budget with the request, for example in a header like X-Request-Budget-Ms: 150 or the deadline that gRPC sends with each call. Send a duration, not an absolute time: two machines' clocks disagree, and a monotonic clock's value means nothing outside its own process. The receiver computes its own deadline from the duration it received, minus a margin for the trip back. Two corrections to common claims. First, deadline metadata is advisory: it only helps if the receiving service reads it and enforces it with its own timeouts. Second, when a caller gives up, the server's work does not necessarily stop: dropping a connection or cancelling a client request is a signal the server may or may not act on. Design writes to tolerate work that finishes after the caller left (see Duplicate Writes).",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

HEADER = "X-Request-Budget-Ms"

def outgoing_headers(deadline: float, loop) -> dict[str, str]:
    remaining_ms = max(0, int((deadline - loop.time()) * 1000))
    return {HEADER: str(remaining_ms)}

async def handle(headers: dict[str, str], work):
    # The receiver enforces the budget itself; the header alone stops nothing.
    budget = int(headers.get(HEADER, "2000")) / 1000
    margin = 0.02  # leave time for the response to travel back
    if budget <= margin:
        raise TimeoutError("no budget left to do useful work")
    async with asyncio.timeout(budget - margin):
        return await work()`,
      explanation:
        "Illustrative. outgoing_headers converts what is left into milliseconds for the next hop; handle shows the receiving side turning that number into its own timeout. Without the receiver's asyncio.timeout, the header would just be a number nobody acts on.",
    },
    {
      type: "text",
      content:
        "6. Testing deadlines. Deadline tests should be fast and give the same answer every run. Three techniques do most of the work. Inject the clock: a deadline object that takes a clock function can be driven by a fake clock, so you can assert exact remaining budgets without waiting. Use dependencies that never answer: await an asyncio.Event that is never set, so the only thing that can end the call is your deadline. Count calls: \"no retry after the deadline\" is a statement about how many times the dependency was called, so assert the count, not just the exception.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import time

import pytest

calls = 0

async def never_answers():
    global calls
    calls += 1
    await asyncio.Event().wait()  # only a deadline can end this

async def fetch(budget):
    async with asyncio.timeout(budget):
        return await never_answers()

def test_stops_at_the_deadline_and_calls_once():
    started = time.monotonic()
    with pytest.raises(TimeoutError):
        asyncio.run(fetch(0.05))
    assert time.monotonic() - started < 1.0
    assert calls == 1`,
      explanation:
        "Executable with pytest. The dependency can only be stopped by the deadline, so the test proves the deadline works; the elapsed-time bound is generous so a busy test machine doesn't make it flaky; and the call count proves nothing retried.",
    },
    {
      type: "text",
      content:
        "7. The Proving Grounds. Build the office's shared deadline: a Deadline that records its cutoff once on an injectable monotonic clock and never reports negative time; call_within(), which gives one call at most the smaller of its timeout and the remaining budget and refuses to start after expiry; and retry_within(), which retries transient failures only while the budget lasts. The tests drive your deadline with a fake clock and stuck dependencies, exactly as section 6 describes.",
    },
    {
      type: "text",
      content:
        "8. Debrief. Per-call timeouts protect dependencies; a deadline protects the person waiting. Compute the deadline once, measure it on a monotonic clock, give every call and every retry only what is left, and stop when it is gone. Remember the limits: cancellation takes effect at the next await and can't stop a thread, and a deadline sent to another service only works if that service enforces it. Later on the trail, Hold Your Horses adds concurrency limits, and Last Dispatch combines both in one client.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "PRINCIPLE: Individual timeouts protect operations; deadlines protect users. Spend one budget across the whole request, and know which work your deadline can actually stop.",
    },
  ],
  simulationId: "sim-request-deadlines",
  quizId: "quiz-request-deadlines",
  tags: ["deadlines", "timeouts", "cancellation", "monotonic-clock", "asyncio", "pytest"],
  published: true,
  version: 1,
});
