import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 14 (October 29, 2026). Issue #23. */
export const controllingDownstreamWorkLesson = LessonSchema.parse({
  id: "lesson-controlling-downstream-work-01",
  slug: "controlling-downstream-work",
  title: "Don't Multiply the Damage: Retry Budgets, Request Coalescing, and Adaptive Limits",
  summary:
    "October 29 engineering lab: retry amplification and shared budgets, singleflight request coalescing, AIMD concurrency limits, asyncio.timeout fallbacks, contextvars in middleware, and async generator cleanup.",
  category: "distributed-systems",
  difficulty: "advanced",
  estimatedMinutes: 55,
  learningObjectives: [
    "Count how retries multiply across layers, and cap them with a shared retry budget",
    "Coalesce concurrent cache misses into one call, handling failures and cancelled waiters",
    "Adjust a concurrency limit from observed latency, and test the controller for oscillation",
    "Return a documented fallback when asyncio.timeout expires",
    "Carry request IDs through concurrent requests with contextvars set in middleware",
    "Test early termination and cleanup of async generators",
  ],
  prerequisites: [
    "Slow Is Not Down: Hedged Requests, Bulkheads, and Failure Detection",
    "Out of Time: Deadlines, Consistency, and Concurrency Limits",
    "ContextVars: Trace the Outlaws",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Yesterday's tools contained a single slow dependency. Today is about stopping failures from multiplying: retries that stack across layers, cache misses that turn into stampedes, and fixed limits that are wrong as soon as conditions change. The goal is that the number of incoming requests does not automatically decide how much work lands on a struggling dependency.",
    },

    // 1. Retry amplification
    {
      type: "text",
      content:
        "1. Retry amplification. A request travels the Edge Proxy, then the API Gateway, then the Propagation Service, then the Solar Data API. Each of those three callers retries its call to the next layer 3 times. When the Solar Data API is down, one incoming request becomes 3 x 3 x 3 = 27 calls to it, at exactly the moment it is least able to handle them.",
    },
    {
      type: "code",
      language: "python",
      code: `class RetryBudget:
    """Retries allowed for one incoming request, shared by every layer."""
    def __init__(self, retries: int):
        self.remaining = retries

    def allow_retry(self) -> bool:
        if self.remaining <= 0:
            return False
        self.remaining -= 1
        return True

def with_retries(fn, attempts: int, budget: RetryBudget | None = None):
    def call():
        for attempt in range(1, attempts + 1):
            try:
                return fn()
            except ConnectionError:
                last_try = attempt == attempts
                if last_try or (budget is not None and not budget.allow_retry()):
                    raise
    return call

def count_solar_calls(budget: RetryBudget | None) -> int:
    calls = 0
    def solar_api():
        nonlocal calls
        calls += 1
        raise ConnectionError("solar data API is down")

    # Three callers, each retrying its call to the next layer 3 times.
    propagation = with_retries(solar_api, attempts=3, budget=budget)
    gateway = with_retries(propagation, attempts=3, budget=budget)
    edge = with_retries(gateway, attempts=3, budget=budget)
    try:
        edge()
    except ConnectionError:
        pass
    return calls

def test_three_layers_of_three_attempts_make_27_calls():
    assert count_solar_calls(budget=None) == 27

def test_a_shared_budget_caps_the_damage():
    assert count_solar_calls(budget=RetryBudget(retries=2)) == 3   # 1 try + 2 retries`,
      explanation:
        "The test counts actual downstream calls instead of trusting the configuration. A RetryBudget created once per incoming request and shared by every layer caps the total: first attempts are free, and only two retries are allowed in all, so the outage costs 3 calls instead of 27. The simplest alternative is to retry at one layer only, usually the one closest to the failing dependency.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Real retry budgets are often ratios: retries may be at most 10% of first attempts over a sliding window. Under normal conditions nothing changes; during an outage, retries stop amplifying it. Combine with an overall deadline and backoff with jitter.",
    },

    // 2. Request coalescing
    {
      type: "text",
      content:
        "2. Request coalescing (singleflight). One hundred clients ask for the solar flux index the moment its cache entry expires. Without coalescing, that is 100 calls to the provider: a cache stampede. With coalescing, the first miss starts the fetch and the other 99 wait for the same result: 100 requests, 1 call, 100 responses.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import pytest

class SingleFlight:
    def __init__(self):
        self._inflight: dict[str, asyncio.Task] = {}

    async def do(self, key: str, fetch):
        task = self._inflight.get(key)
        if task is None:
            task = asyncio.create_task(fetch())
            self._inflight[key] = task
            task.add_done_callback(lambda _: self._inflight.pop(key, None))   # never cache failures
        return await asyncio.shield(task)    # a waiter's cancellation must not cancel the shared call

def counting_provider(delay: float = 0.05, fail: bool = False):
    calls = []
    async def fetch():
        calls.append(1)
        await asyncio.sleep(delay)
        if fail:
            raise TimeoutError("provider timed out")
        return {"sfi": 142}
    return fetch, calls

def test_100_concurrent_misses_make_one_call():
    async def scenario():
        flight, (fetch, calls) = SingleFlight(), counting_provider()
        results = await asyncio.gather(*(flight.do("solar-flux", fetch) for _ in range(100)))
        return results, calls
    results, calls = asyncio.run(scenario())
    assert len(calls) == 1 and results == [{"sfi": 142}] * 100

def test_a_shared_failure_reaches_every_waiter_and_is_not_cached():
    async def scenario():
        flight = SingleFlight()
        failing, _ = counting_provider(fail=True)
        outcomes = await asyncio.gather(*(flight.do("k", failing) for _ in range(5)),
                                        return_exceptions=True)
        assert all(isinstance(o, TimeoutError) for o in outcomes)
        healthy, calls = counting_provider()
        return await flight.do("k", healthy), calls          # the next caller tries again
    result, calls = asyncio.run(scenario())
    assert result == {"sfi": 142} and len(calls) == 1

def test_one_waiter_cancelling_does_not_cancel_the_others():
    async def scenario():
        flight, (fetch, calls) = SingleFlight(), counting_provider()
        quitter = asyncio.create_task(flight.do("k", fetch))
        stayer = asyncio.create_task(flight.do("k", fetch))
        await asyncio.sleep(0.01)
        quitter.cancel()
        with pytest.raises(asyncio.CancelledError):
            await quitter
        return await stayer, calls
    result, calls = asyncio.run(scenario())
    assert result == {"sfi": 142} and len(calls) == 1`,
      explanation:
        "The three tests cover the hard parts. Success: one call serves 100 callers. Failure: every waiter gets the error, and the failed result is not kept, so the next caller tries again. Cancellation: asyncio.shield() lets one waiter give up without cancelling the shared fetch the others still need. Keys are independent: a slow fetch for one key never blocks another.",
    },

    // 3. Adaptive concurrency
    {
      type: "text",
      content:
        "3. Adaptive concurrency limits. A fixed limit of 20 is right for one load level and wrong for the next. An adaptive limiter watches latency and adjusts. The classic rule is AIMD, borrowed from TCP congestion control: when latency exceeds the target, halve the limit (back off fast); otherwise add one (probe slowly).",
    },
    {
      type: "code",
      language: "python",
      code: `class AimdLimiter:
    """Additive increase, multiplicative decrease, as in TCP congestion control."""
    def __init__(self, initial: int, minimum: int = 1, maximum: int = 100,
                 target_latency_ms: float = 100.0):
        self.limit, self.minimum, self.maximum = initial, minimum, maximum
        self.target = target_latency_ms

    def observe(self, latency_ms: float) -> int:
        if latency_ms > self.target:
            self.limit = max(self.minimum, self.limit // 2)   # back off fast
        else:
            self.limit = min(self.maximum, self.limit + 1)    # probe slowly
        return self.limit

def latency_ms(concurrency: int, capacity: int) -> float:
    # 50 ms when under capacity; queueing makes it grow in proportion beyond that.
    return 50.0 * max(1.0, concurrency / capacity)

def run(limiter: AimdLimiter, capacity: int, ticks: int) -> list[int]:
    return [limiter.observe(latency_ms(limiter.limit, capacity)) for _ in range(ticks)]

def test_backs_off_under_overload_and_recovers_gradually():
    limiter = AimdLimiter(initial=20)
    overload = run(limiter, capacity=5, ticks=10)           # the dependency degrades
    assert min(overload) <= 10                              # backed off quickly
    assert max(overload[-5:]) <= 11                         # and stays near capacity

    recovery = run(limiter, capacity=20, ticks=30)          # the dependency recovers
    steps = [b - a for a, b in zip(recovery, recovery[1:])]
    assert max(steps) <= 1                                  # never jumps up
    assert recovery[-1] > max(overload[-5:])                # capacity is restored

def test_steady_state_oscillation_is_bounded():
    limiter = AimdLimiter(initial=20)
    history = run(limiter, capacity=20, ticks=200)[50:]
    assert min(history) >= 20 and max(history) <= 41        # a sawtooth, not a collapse`,
      explanation:
        "The latency model is deliberately simple: 50 ms under capacity, growing in proportion above it. The tests check that the limiter backs off within a few observations when capacity drops to 5, recovers by at most one step per observation when it returns to 20, and in steady state cycles between 20 and 41 instead of collapsing or growing without bound. That sawtooth is AIMD's normal oscillation; a test should pin its range.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "The controller is code with failure modes of its own: it can oscillate, react to noise, or starve traffic after a single slow request. Feed it percentiles over a window rather than single samples, and test it under a changing load model before trusting it in production.",
    },

    // 4. asyncio.timeout
    {
      type: "text",
      content:
        "4. asyncio.timeout() recap. Out of Time: Deadlines, Consistency, and Concurrency Limits covered timeout() and timeout_at() for deadlines. The pattern here is the fallback: when the provider does not answer in time, return the documented degraded response instead of hanging or leaking a raw error.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import time
from unittest.mock import AsyncMock

async def fetch_solar_data(client) -> dict:
    try:
        async with asyncio.timeout(0.1):
            return await client.get("/solar-data")
    except TimeoutError:
        return {"status": "unavailable"}                    # the documented fallback

async def never_completes(*args):
    await asyncio.Event().wait()

def test_hung_dependency_returns_the_fallback_on_time():
    client = AsyncMock()
    client.get.side_effect = never_completes
    started = time.monotonic()
    assert asyncio.run(fetch_solar_data(client)) == {"status": "unavailable"}
    assert time.monotonic() - started < 0.5`,
      explanation:
        "A mock that never completes is the most reliable way to test a timeout. Assert both the fallback and that it arrived on time. Cancellation is cooperative: a dependency that catches and suppresses CancelledError can make the timeout late.",
    },

    // 5. contextvars in middleware
    {
      type: "text",
      content:
        "5. contextvars in FastAPI middleware. ContextVars: Trace the Outlaws introduced ContextVar. In a web service, the natural place to set the request ID is middleware: set it before the handler runs, reset it afterwards, and every function and log line underneath can read it without a parameter. asyncio tasks get a copy of the context when they are created, so concurrent requests cannot see each other's values.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import uuid
from contextvars import ContextVar
import httpx
from fastapi import FastAPI, Request

request_id: ContextVar[str] = ContextVar("request_id", default="unknown")
log: list[tuple[str, str]] = []

app = FastAPI()

@app.middleware("http")
async def bind_request_id(request: Request, call_next):
    token = request_id.set(request.headers.get("x-request-id") or str(uuid.uuid4()))
    try:
        response = await call_next(request)
        response.headers["x-request-id"] = request_id.get()
        return response
    finally:
        request_id.reset(token)                             # nothing leaks to the next request

async def load_forecast(step: str) -> None:
    log.append((request_id.get(), step))                    # no request_id parameter needed
    await asyncio.sleep(0.01)                               # interleave with the other request

@app.get("/forecast")
async def forecast():
    await load_forecast("start")
    await load_forecast("end")
    return {"request_id": request_id.get()}

def test_concurrent_requests_keep_their_own_ids():
    async def scenario():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await asyncio.gather(
                client.get("/forecast", headers={"x-request-id": "req-A"}),
                client.get("/forecast", headers={"x-request-id": "req-B"}),
            )

    a, b = asyncio.run(scenario())
    assert a.json() == {"request_id": "req-A"} and b.headers["x-request-id"] == "req-B"
    assert sorted(log) == [("req-A", "end"), ("req-A", "start"),
                           ("req-B", "end"), ("req-B", "start")]
    assert request_id.get() == "unknown"`,
      explanation:
        "httpx.ASGITransport sends two requests concurrently into the app in-process. Each handler sleeps between its two log lines, so the requests interleave, and every log entry still carries its own request's ID. The final assertion checks that nothing leaked out of the requests. Keep important business inputs as explicit parameters; context variables suit cross-cutting data such as tracing and logging.",
    },

    // 6. Async generators
    {
      type: "text",
      content:
        "6. Testing async generators. Async generators stream results (database rows, telemetry, PSK Reporter spots) without loading everything into memory. Test the early-exit path as carefully as the full one: anext() takes one item, aclose() stops the generator and runs its finally block.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextlib import aclosing

events: list[str] = []

async def observations(count: int):
    events.append("open cursor")
    try:
        for observation_id in range(count):
            yield {"id": observation_id}
    finally:
        events.append("close cursor")                       # runs on early close too

def test_anext_and_aclose():
    async def scenario():
        stream = observations(3)
        first = await anext(stream)
        await stream.aclose()                               # stop early
        return first
    events.clear()
    assert asyncio.run(scenario()) == {"id": 0}
    assert events == ["open cursor", "close cursor"]

def test_break_leaves_the_generator_open_unless_you_close_it():
    async def scenario():
        stream = observations(1_000)
        async for observation in stream:
            if observation["id"] == 2:
                break
        events.append("after plain break")                  # cursor still open here
        await stream.aclose()

        async with aclosing(observations(1_000)) as stream:
            async for observation in stream:
                if observation["id"] == 2:
                    break
        events.append("after aclosing block")               # already closed
    events.clear()
    asyncio.run(scenario())
    assert events == ["open cursor", "after plain break", "close cursor",
                      "open cursor", "close cursor", "after aclosing block"]`,
      explanation:
        "The second test shows a real trap: break exits an async for loop but does not close the generator, so the cursor stays open until someone calls aclose() or the garbage collector finalizes it. contextlib.aclosing() closes it when the block exits. These tests use asyncio.run(); with pytest-asyncio you can write them as async def tests instead.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: Build a request-coalescing solar data client. (1) Cache successful responses by request key. (2) Use an asyncio.Lock per key so simultaneous cache misses do not trigger duplicate API calls. (3) Apply a 2-second timeout to the external request. (4) Let different keys be fetched concurrently. (5) Return a controlled error when the provider times out. Tests: 10 simultaneous requests for the same key call the API once; requests for two different keys fetch concurrently; a provider timeout caches nothing and the next request can retry.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from collections import defaultdict

class ProviderUnavailable(Exception):
    pass

class SolarDataClient:
    def __init__(self, fetch, timeout: float = 2.0):
        self.fetch = fetch                                  # injected: a fake in tests
        self.timeout = timeout
        self.cache: dict[str, dict] = {}
        self.locks: defaultdict[str, asyncio.Lock] = defaultdict(asyncio.Lock)

    async def get(self, key: str) -> dict:
        ...  # TODO: return the cached value; otherwise take this key's lock,
             #       check the cache again, fetch under asyncio.timeout, cache only
             #       successes, and raise ProviderUnavailable on timeout

def test_ten_concurrent_requests_one_call(): ...
def test_different_keys_fetch_concurrently(): ...
def test_timeout_caches_nothing_and_next_request_retries(): ...`,
      explanation:
        "Checking the cache again after acquiring the lock is what makes the waiters reuse the first caller's result. Bonus: cancel callers and verify that the others still get the result. With per-key locks, a cancelled waiter simply stops waiting, but cancelling the caller that holds the lock cancels the fetch itself, and the next waiter has to fetch again. The shared task plus shield() from section 2 avoids that.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: Your FastAPI endpoint gets a sudden spike of 5,000 requests, most for the same data, and the external provider starts timing out. How do you protect the service? Check whether the requests share a cache key; if so, cache and coalesce so the provider sees one call per key. Enforce concurrency limits and request deadlines so the spike cannot exhaust workers or connections, and allow bounded retries only where they help. If the provider stays unhealthy, open a circuit breaker or serve a degraded response. Then prove it under load by measuring downstream call counts, active tasks, error rates, and p95/p99 latency.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: The number of incoming requests should not automatically determine the amount of downstream work. Good backend architecture controls how work expands, especially when dependencies are already struggling.",
    },
  ],
  simulationId: "sim-controlling-downstream-work-01",
  quizId: "quiz-controlling-downstream-work-01",
  tags: [
    "retries",
    "retry-budget",
    "singleflight",
    "caching",
    "adaptive-concurrency",
    "asyncio",
    "contextvars",
  ],
  published: true,
  version: 1,
});
