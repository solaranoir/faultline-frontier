import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 2 (October 17, 2026). Issue #11. */
export const deadlinesAndConcurrencyLesson = LessonSchema.parse({
  id: "lesson-deadlines-and-concurrency-01",
  slug: "deadlines-and-concurrency",
  title: "Out of Time: Deadlines, Consistency, and Concurrency Limits",
  summary:
    "October 17 engineering lab: end-to-end deadlines, read-after-write consistency, fault injection, asyncio.timeout, Semaphore, and request-scoped context.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 50,
  codingChallengeId: "challenge-warmup-timeout",
  learningObjectives: [
    "Distinguish per-call timeouts from an end-to-end deadline and propagate the remaining budget",
    "Test read-after-write behavior with bounded polling instead of fixed sleeps",
    "Use deterministic fault injection before chaos experiments",
    "Enforce async deadlines with asyncio.timeout() without swallowing cancellation",
    "Limit concurrency with asyncio.Semaphore and explain why it is not a rate limiter",
    "Keep request IDs isolated across concurrent tasks with contextvars",
  ],
  prerequisites: [
    "Python async/await fundamentals",
    "Basic pytest usage",
    "ContextVars: Trace the Outlaws",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: A request that is slow, partially successful, or interrupted is the normal case in a distributed system, not the exception. This lab is about bounding how long work can run, how much of it runs at once, and what callers can observe afterwards.",
    },

    // 1. Timeouts and deadline propagation
    {
      type: "text",
      content:
        "1. Timeouts vs deadlines. A timeout limits how long one operation waits. A deadline is the moment the whole request must finish, including every downstream call and retry. An endpoint with a 2-second deadline that calls three services in sequence, each with a 1-second timeout, can take 3 seconds even though every timeout looks reasonable.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def handle_request(services, budget_seconds: float = 2.0):
    loop = asyncio.get_running_loop()
    deadline = loop.time() + budget_seconds  # loop.time() is monotonic

    results = []
    for call in services:
        # Each call gets whatever is left of the budget, never a fresh second.
        async with asyncio.timeout_at(deadline):
            results.append(await call())
    return results`,
      explanation:
        "asyncio.timeout_at() takes an absolute time on the event loop's monotonic clock, so every downstream call shares one budget. When the deadline passes, the in-flight call is cancelled and TimeoutError is raised. A gateway can map that to HTTP 504, and a retry loop must check the remaining budget before trying again.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Testing tip: replace a dependency with one that never responds (await an asyncio.Event that is never set). Assert that the handler stops at the deadline, returns the gateway error, and makes no retry after the deadline has expired. Count calls to prove it.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Individual timeouts protect operations. End-to-end deadlines protect users. Across services, send the remaining budget (for example as a header such as a gRPC deadline) so downstream work stops when nobody is waiting for it.",
    },

    // 2. Read-after-write consistency
    {
      type: "text",
      content:
        "2. Read-after-write consistency. A write can succeed on the primary while a read replica still serves the old value: POST /profile updates the primary and returns 200, then GET /profile hits a replica that has not caught up yet. Successful persistence does not guarantee immediate visibility everywhere.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def eventually(check, *, timeout: float = 2.0, interval: float = 0.05):
    """Poll until check() is truthy or the timeout expires."""
    async with asyncio.timeout(timeout):
        while not await check():
            await asyncio.sleep(interval)

async def test_profile_update_becomes_visible(client):
    await client.post("/profile", json={"name": "Wyatt"})

    async def updated():
        response = await client.get("/profile")
        return response.json()["name"] == "Wyatt"

    await eventually(updated)`,
      explanation:
        "Bounded polling fails fast when the guarantee is broken and finishes as soon as it holds. A fixed sleep(1) is both slow and flaky. If the system promises read-your-writes, assert immediately instead of polling: the test should match the guarantee you document.",
    },

    // 3. Fault injection vs chaos engineering
    {
      type: "text",
      content:
        "3. Fault injection vs chaos engineering. Fault injection deliberately introduces a specific, controlled failure, such as a Redis connection error in an integration test. Chaos engineering turns that into experiments on a whole running system. With PostgreSQL and Redis behind a FastAPI service, inject a Redis failure and ask: does the service keep serving with reduced functionality, return a controlled error, exhaust its connection pool, and recover once Redis is back?",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Start with deterministic fault injection in integration tests, where failures are repeatable and assertions are precise. Move to unpredictable infrastructure failures only once those pass. Test whether the system degrades gracefully, not just whether it notices the failure.",
    },

    // 4. asyncio.timeout
    {
      type: "text",
      content:
        "4. asyncio.timeout(). Added in Python 3.11, it is an async context manager that cancels the work inside it when the delay expires and converts that cancellation into TimeoutError outside the block.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def fetch_data():
    await asyncio.sleep(5)
    return {"status": "ready"}

async def main():
    try:
        async with asyncio.timeout(2):
            print(await fetch_data())
    except TimeoutError:
        print("Dependency timed out")

asyncio.run(main())  # prints: Dependency timed out`,
      explanation:
        "The timeout works by cancelling the task. Cancellation is cooperative: code that catches CancelledError and does not re-raise it (for example a broad except BaseException) can stop the timeout from working.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Never swallow asyncio.CancelledError. If you must clean up, use try/finally or catch it, clean up, and re-raise. In tests, use a mock that never completes and assert both the TimeoutError and that the dependency observed its cancellation.",
    },

    // 5. Semaphore
    {
      type: "text",
      content:
        "5. asyncio.Semaphore. A semaphore limits how many coroutines can be inside a protected section at once. Ten tasks can be scheduled, but with Semaphore(3) only three occupy the section at a time. Use it to avoid overwhelming a database, an HTTP API, or any dependency with limited capacity.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def test_never_more_than_three_in_flight():
    semaphore = asyncio.Semaphore(3)
    active = peak = 0
    release = asyncio.Event()

    async def fetch(record_id: int) -> int:
        nonlocal active, peak
        async with semaphore:
            active += 1
            peak = max(peak, active)
            await release.wait()  # hold the slot: no real sleeping
            active -= 1
            return record_id

    tasks = [asyncio.create_task(fetch(i)) for i in range(10)]
    await asyncio.sleep(0)  # let every task reach the semaphore
    assert active == 3

    release.set()
    assert await asyncio.gather(*tasks) == list(range(10))
    assert peak == 3`,
      explanation:
        "Track active and peak counts, and use an Event instead of sleep so the test is fast and deterministic.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "A semaphore limits concurrent operations, not requests per second. Three slots with 10 ms calls is still 300 requests per second. If a dependency has a rate limit, you need a rate limiter (for example a token bucket) as well.",
    },

    // 6. contextvars
    {
      type: "text",
      content:
        "6. contextvars for request-scoped state. A ContextVar holds a value per execution context, so concurrent requests can each carry their own request ID for logs and traces without global mutable state.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextvars import ContextVar

request_id: ContextVar[str] = ContextVar("request_id", default="unknown")

async def process_request(identifier: str) -> str:
    token = request_id.set(identifier)
    try:
        await asyncio.sleep(0.1)
        return f"Processing {request_id.get()}"
    finally:
        request_id.reset(token)

async def main():
    print(await asyncio.gather(
        process_request("REQ-100"),
        process_request("REQ-200"),
    ))  # ['Processing REQ-100', 'Processing REQ-200']

asyncio.run(main())`,
      explanation:
        "gather() wraps each coroutine in a task, and each task runs in a copy of the creator's context, so the two IDs never leak into each other. Context does not cross process or network boundaries on its own: send the ID in a header and set it again on the other side.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: Build a resilient async client that fetches from five simulated services. (1) Allow at most two concurrent requests with asyncio.Semaphore(2). (2) Give each request a 1-second timeout. (3) Make one dependency take 3 seconds. (4) Attach a unique request ID to each operation with contextvars. (5) Return the successful results and record which requests timed out.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextvars import ContextVar

request_id: ContextVar[str] = ContextVar("request_id", default="-")

async def fetch_all(services: dict[str, "Callable[[], Awaitable[dict]]"],
                    limit: int = 2, timeout: float = 1.0):
    # TODO: one Semaphore shared by every call.
    # TODO: for each service, set request_id, then
    #       async with semaphore: async with asyncio.timeout(timeout): ...
    # TODO: return (results: dict[str, dict], timed_out: list[str]).
    raise NotImplementedError`,
      explanation:
        "Decide deliberately whether the timeout starts before or after acquiring the semaphore. Waiting in line for a slot is time the caller spends too, so an end-to-end deadline should include it.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus: write pytest tests that prove the concurrency limit (peak active is 2) and the timeout behavior without long real sleeps. Use Events for the slow service and scale the timeout down (for example 0.05 s) in tests.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: What is the difference between a timeout, a circuit breaker, and a rate limiter? A timeout bounds how long one operation waits (abort an API call after 2 seconds). A circuit breaker stops calling a dependency that keeps failing (reject calls for a while after repeated failures). A rate limiter controls how often requests are made or accepted (100 requests per minute). They complement each other but solve different problems.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Concurrency is not the same as capacity. A service can juggle 1,000 concurrent tasks and still overwhelm a database that supports 20 active queries. Control how much work enters the system, how long it can run, and what happens when it fails.",
    },
  ],
  simulationId: "sim-deadlines-and-concurrency-01",
  quizId: "quiz-deadlines-and-concurrency-01",
  tags: [
    "timeouts",
    "deadlines",
    "consistency",
    "fault-injection",
    "asyncio",
    "semaphore",
    "contextvars",
    "pytest",
  ],
  published: true,
  version: 1,
});
