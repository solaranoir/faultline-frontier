import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 25 (November 9). Issue #37. */
export const adaptiveLimitsLesson = LessonSchema.parse({
  id: "lesson-adaptive-limits-01",
  slug: "adaptive-limits",
  title: "Measured Reactions: Adaptive Limits, Retry Budgets, and Honest Load Tests",
  summary:
    "How aggressively a service reacts to failure: coordinated omission in load tests, ratio retry budgets with replenishment, why a bigger pool can lower throughput, adaptive limits that never kill running work, semaphore cancellation safety, and trace context across child tasks. Ends with a graded challenge.",
  category: "distributed-systems",
  difficulty: "advanced",
  estimatedMinutes: 50,
  learningObjectives: [
    "Recognize coordinated omission, and measure latency from intended send times with an open-loop generator",
    "Cap retries at a fraction of original traffic with a replenishing budget, and fail fast when it runs out",
    "Explain with a contention model why adding database connections can reduce throughput",
    "Lower a concurrency limit for new admissions without cancelling work already running",
    "Show that async with releases a semaphore permit on cancellation, and a bare acquire() does not",
    "Keep trace IDs correct across hundreds of concurrent requests and their child tasks",
  ],
  prerequisites: [
    "Don't Multiply the Damage: Retry Budgets, Request Coalescing, and Adaptive Limits",
    "ContextVars: Trace the Outlaws",
    "The Noisy Neighbor: Tenant Fairness, Priority Starvation, and Bounded Retries",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Radio Atlas load test passes every release: p99 latency 10 ms at 100 requests a second. Then the database stalls for five seconds in production, clients retry, the API raises its pool size to cope, and the outage lasts an hour. The load test never saw the stall the way users did, the retries had no ceiling, and the bigger pool made the database slower. This module is about reacting to failure in measured amounts, and about measuring honestly. It ends with a graded challenge: The Adaptive Client.",
    },

    // 1. Coordinated omission
    {
      type: "text",
      content:
        "1. Coordinated omission in load testing. A closed-loop load generator sends a request, waits for the response, then sends the next. When the service stalls, the generator stalls with it, so the requests real users would have sent during the stall are never sent and never measured. The test coordinates with the system it is testing, and omits exactly the samples that matter. An open-loop generator sends on a schedule, whatever the service is doing, and measures latency from the time each request was meant to be sent.",
    },
    {
      type: "code",
      language: "python",
      code: `import statistics

SERVICE_MS = 10
STALL = (1_000, 6_000)  # the service freezes from 1 s to 6 s


def serve(arrival, free_at):
    """One server, FIFO. Returns when this request finishes."""
    start = max(arrival, free_at)
    if STALL[0] <= start < STALL[1]:
        start = STALL[1]
    return start + SERVICE_MS


def closed_loop(duration_ms, rate_per_s):
    """Sends the next request only after the previous response."""
    gap, now, free_at, latencies = 1_000 // rate_per_s, 0, 0, []
    while now < duration_ms:
        done = serve(now, free_at)
        latencies.append(done - now)
        free_at = done
        now = max(now + gap, done)  # waits for the slow response: arrivals are omitted
    return latencies


def open_loop(duration_ms, rate_per_s):
    """Sends on schedule, whatever the service is doing."""
    gap, free_at, latencies = 1_000 // rate_per_s, 0, []
    for arrival in range(0, duration_ms, gap):
        done = serve(arrival, free_at)
        latencies.append(done - arrival)  # measured from the intended send time
        free_at = done
    return latencies


def p99(values):
    return statistics.quantiles(values, n=100)[98]


def test_closed_loop_hides_the_stall():
    closed = closed_loop(10_000, rate_per_s=100)
    opened = open_loop(10_000, rate_per_s=100)

    assert len(closed) < 600 and len(opened) == 1_000  # the closed loop missed ~500 arrivals
    assert max(closed) >= 5_000 and p99(closed) <= SERVICE_MS  # one slow sample, then calm
    assert p99(opened) > 4_000  # what users arriving on their own would see`,
      explanation:
        "Both generators target 100 requests a second for 10 seconds against a service that freezes from 1 s to 6 s. The closed loop records 500 samples: one 5-second response, then calm, so its p99 is 10 ms. The open loop records all 1,000 arrivals, about 500 of which queued behind the stall, and its p99 is over 5 seconds. Two checks catch this in real tools: compare the achieved request rate with the intended one, and make sure latency includes time spent waiting to be sent.",
    },

    // 2. Retry budgets
    {
      type: "text",
      content:
        "2. Retry budgets as a mechanism. Don't Multiply the Damage shared one budget across the layers of a single request. A service-wide budget limits retries to a fraction of all traffic: every original request deposits a little credit (0.1 for a 10% budget), every retry spends one, and the balance is capped so a quiet hour cannot build up a burst. When the budget is empty, the request fails immediately instead of adding load.",
    },
    {
      type: "code",
      language: "python",
      code: `import random


class RetryBudget:
    """Retries may be at most ratio of original requests, with a small cap."""

    def __init__(self, ratio=0.1, cap=10.0):
        self.ratio, self.cap, self.balance = ratio, cap, 0.0

    def record_request(self):
        self.balance = min(self.cap, self.balance + self.ratio)  # replenishment

    def allow_retry(self):
        if self.balance < 1:
            return False
        self.balance -= 1
        return True


def run(requests, failure_rate, seed=3):
    rng, budget = random.Random(seed), RetryBudget()
    calls = retries = failed_fast = 0
    for _ in range(requests):
        budget.record_request()
        calls += 1
        if rng.random() >= failure_rate:
            continue
        if budget.allow_retry():
            retries += 1
            calls += 1
        else:
            failed_fast += 1  # predictable failure instead of more load
    return calls, retries, failed_fast


def test_retries_stay_within_ten_percent_at_fifty_percent_failure():
    calls, retries, failed_fast = run(1_000, failure_rate=0.5)
    assert retries <= 100
    assert calls <= 1_100
    assert failed_fast > 300  # most failures are reported, not retried


def test_a_healthy_dependency_still_gets_its_occasional_retry():
    _, retries, failed_fast = run(1_000, failure_rate=0.02)
    assert failed_fast <= 2 and retries >= 15`,
      explanation:
        "At a 50% failure rate over 1,000 requests, exactly 100 retries are allowed and 409 failures are reported immediately, so the dependency sees at most 1,100 calls instead of 1,500. At 2% failure, nearly every failure still gets its retry. The seeded random generator keeps the test exact. Across several workers, the budget needs to be shared and updated atomically, or each worker gets its own 10%.",
    },

    // 3. Bigger pools
    {
      type: "text",
      content:
        "3. Why a bigger pool can make things worse. When the database is already saturated, more concurrent queries add contention: lock waits, memory pressure, cache misses. The Universal Scalability Law models this: throughput grows with concurrency at first, flattens because of contention, then falls because of coordination costs between the concurrent queries.",
    },
    {
      type: "code",
      language: "python",
      code: `def throughput(connections, contention=0.03, coherence=0.002):
    """Universal Scalability Law: useful work per unit time with N concurrent queries."""
    n = connections
    return n / (1 + contention * (n - 1) + coherence * n * (n - 1))


def best_pool_size(limit=200):
    return max(range(1, limit), key=throughput)


def test_more_connections_can_mean_less_throughput():
    best = best_pool_size()
    assert 15 <= best <= 30
    assert throughput(2 * best) < throughput(best)  # doubling the pool lowers throughput
    assert throughput(100) < 0.75 * throughput(best)`,
      explanation:
        "With these illustrative coefficients, throughput peaks at 22 concurrent queries. Doubling the pool to 44 lowers it, and at 100 the database does about half the useful work it did at 22. The coefficients for a real database come from measuring it at several concurrency levels. This is the case for adaptive limits: the right concurrency moves when the dependency degrades, and a fixed, generous pool cannot follow it.",
    },

    // 4. Adaptive limits
    {
      type: "text",
      content:
        "4. Adaptive concurrency limits (recap). Don't Multiply the Damage built an AIMD limiter and tested its oscillation. The brief adds the subtle part: when the limit drops from 40 to 20, the 35 requests already running keep running. A lower limit controls admission from then on; it does not cancel work in progress, which would waste it and often make the overload worse. The graded challenge tests exactly this.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Testing tip: let the dependency's latency rise with concurrency, push load past capacity, and assert that the limit falls, that in-flight requests above the new limit still finish, and that new requests are admitted again only once the in-flight count drops below the limit.",
    },

    // 5. Semaphore cancellation
    {
      type: "text",
      content:
        "5. asyncio.Semaphore and cancellation safety. A cancelled request must give its permit back, or every cancellation permanently shrinks the limit. async with does that in every case. A bare acquire() followed by work and then release() leaks the permit whenever the work raises or is cancelled.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest


async def scenario(use_async_with):
    semaphore = asyncio.Semaphore(2)
    entered = [asyncio.Event() for _ in range(3)]
    finish = asyncio.Event()

    async def worker(i):
        if use_async_with:
            async with semaphore:
                entered[i].set()
                await finish.wait()
        else:
            await semaphore.acquire()  # the risky pattern: no try/finally
            entered[i].set()
            await finish.wait()
            semaphore.release()

    tasks = [asyncio.create_task(worker(i)) for i in range(3)]
    await asyncio.wait_for(asyncio.gather(entered[0].wait(), entered[1].wait()), 1)
    tasks[0].cancel()  # one holder is cancelled mid-work
    with pytest.raises(asyncio.CancelledError):
        await tasks[0]
    try:
        await asyncio.wait_for(entered[2].wait(), timeout=0.1)
        third_got_in = True
    except TimeoutError:
        third_got_in = False
    finish.set()
    for task in tasks:
        task.cancel()
    await asyncio.gather(*tasks, return_exceptions=True)
    return third_got_in


def test_async_with_releases_the_permit_on_cancellation():
    assert asyncio.run(scenario(use_async_with=True)) is True


def test_manual_acquire_leaks_it():
    assert asyncio.run(scenario(use_async_with=False)) is False`,
      explanation:
        "Three workers share two permits. The first two enter and block; then the first is cancelled. With async with, its permit is released and the third worker gets in. With the bare acquire(), the cancelled worker never reaches release(), so the third worker waits until the 0.1 s timeout. Events control who is inside when, so the test does not depend on timing.",
    },

    // 6. Context across child tasks
    {
      type: "text",
      content:
        "6. Request-scoped tracing across child tasks. ContextVars: Trace the Outlaws showed one ContextVar per request. Real handlers fan out: a request starts child tasks for the database, the cache, and another API, and every log line from those children needs the request's trace ID. Child tasks copy the current context when they are created, so they inherit the trace; changes they make stay in their own copy.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextvars import ContextVar

trace_id = ContextVar("trace_id", default=None)
current_trace = {"id": None}  # the bug: one global shared by every request


async def child(step):
    await asyncio.sleep(0)
    return f"{trace_id.get()}:{step}"


async def handler(identifier):
    token = trace_id.set(identifier)
    try:
        async with asyncio.TaskGroup() as tg:  # children copy the context when created
            tasks = [tg.create_task(child(step)) for step in ("db", "cache", "api")]
        return [t.result() for t in tasks]
    finally:
        trace_id.reset(token)


async def global_handler(identifier):
    current_trace["id"] = identifier
    await asyncio.sleep(0)  # another request runs here and overwrites it
    return current_trace["id"]


def test_two_hundred_requests_keep_their_own_trace():
    async def scenario():
        ids = [f"trace-{n}" for n in range(200)]
        results = await asyncio.gather(*(handler(i) for i in ids))
        assert trace_id.get() is None  # reset() left nothing behind
        return ids, results

    ids, results = asyncio.run(scenario())
    for identifier, steps in zip(ids, results, strict=True):
        assert steps == [f"{identifier}:db", f"{identifier}:cache", f"{identifier}:api"]


def test_child_changes_do_not_leak_to_the_parent():
    async def scenario():
        trace_id.set("parent")

        async def rename():
            trace_id.set("child")

        await asyncio.create_task(rename())
        return trace_id.get()

    assert asyncio.run(scenario()) == "parent"


def test_a_global_variable_mixes_requests_up():
    async def scenario():
        return await asyncio.gather(*(global_handler(f"trace-{n}") for n in range(3)))

    assert asyncio.run(scenario()) == ["trace-2", "trace-2", "trace-2"]`,
      explanation:
        "Two hundred concurrent requests each start three children in a TaskGroup, and every child reports its own request's trace ID. After the requests, the variable is back to its default, because each handler reset its token. A child that sets the variable does not change its parent's value. The last test is the bug these replace: a plain global, overwritten by whichever request ran last. Across processes the trace ID has to travel in headers or message metadata.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: The Adaptive Client, a graded challenge in the Proving Grounds. Build AdaptiveClient.request(): reject at once with Overloaded when in_flight has reached the current limit, run the call with a timeout, add 1 to the limit on success (up to the maximum), halve it on a timeout (down to the minimum), leave it alone for other errors and cancellation, and always release the request's slot. Public tests: healthy growth, timeouts halving the limit, the floor and ceiling, cancellation releasing capacity, and five concurrent requests against a limit of three. A hidden test lowers the limit while requests are running and checks that they finish and that admission resumes at the right moment.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus (not graded): add the RetryBudget from section 2 so the client retries a timed-out request only while the budget allows, then drive it with the open-loop generator from section 1 against a dependency whose latency rises with concurrency, and plot the limit over time.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: Your FastAPI service performs well under normal load, but latency spikes during a partial database outage, clients retry, and the service becomes unavailable. How do you investigate and improve it? Look at request and retry rates, pool utilization, queue wait time, and latency distributions: are retries amplifying the traffic, and are requests holding connections while waiting on slow work? Add bounded retry budgets, end-to-end deadlines, and admission control; adaptive concurrency can reduce pressure on the database while it is degraded. Validate with open-loop load tests and fault injection. Why might a bigger connection pool make it worse? Because a saturated database does less useful work with more concurrent queries: more contention, more lock waits, more memory pressure.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A reliable system controls not only how much work it accepts, but how aggressively it reacts when that work fails. Retries, limits, deadlines, and measurement form one feedback loop; tune them together.",
    },
  ],
  simulationId: "sim-adaptive-limits-01",
  quizId: "quiz-adaptive-limits-01",
  codingChallengeId: "challenge-adaptive-client",
  tags: [
    "load-testing",
    "retry-budgets",
    "adaptive-concurrency",
    "semaphores",
    "contextvars",
    "asyncio",
  ],
  published: true,
  version: 1,
});
