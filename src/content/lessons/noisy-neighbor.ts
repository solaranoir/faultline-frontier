import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 24 (November 8). Issue #36. */
export const noisyNeighborLesson = LessonSchema.parse({
  id: "lesson-noisy-neighbor-01",
  slug: "noisy-neighbor",
  title: "The Noisy Neighbor: Tenant Fairness, Priority Starvation, and Bounded Retries",
  summary:
    "When every client behaves reasonably and the system still fails some of them: retry amplification across layers, bounded hedging, per-tenant limits, wait_for vs timeout, round-robin with deque, priority aging, and deficit round-robin for jobs of unequal cost. Ends with a graded challenge.",
  category: "distributed-systems",
  difficulty: "advanced",
  estimatedMinutes: 50,
  learningObjectives: [
    "Count how retries multiply across layers, and retry at one deliberate boundary instead",
    "Hedge a slow read, cancel the loser, and measure the extra requests",
    "Show that a global limit lets one tenant take every slot, and add a per-tenant limit",
    "Choose between asyncio.wait_for() and asyncio.timeout(), and explain why cleanup can overrun both",
    "Detect starvation in a priority queue and fix it with aging and a waiting-time SLO",
    "Share work fairly between tenants whose jobs cost different amounts, with deficit round-robin",
  ],
  prerequisites: [
    "Don't Multiply the Damage: Retry Budgets, Request Coalescing, and Adaptive Limits",
    "Slow Is Not Down: Hedged Requests, Bulkheads, and Failure Detection",
    "The Overloaded Outpost: Partial Batches, Lag, and Admission Control",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Radio Atlas serves a dozen research groups from one API with a global limit of 20 concurrent requests. One group starts a bulk backfill and sends 100 requests at once. Nothing is broken: the limit holds, CPU is fine, the backfill gets served. Every other group waits behind it, and to them the service looks down. This module is about the failures where each part behaves reasonably and the whole is unfair: retries that multiply, hedges that double load, schedulers that starve. It ends with a graded challenge: The Noisy Neighbor.",
    },

    // 1. Retry amplification
    {
      type: "text",
      content:
        "1. Retry amplification (recap). Don't Multiply the Damage covered retry budgets. The brief's numbers are worth testing directly: when the client, the API, and the propagation service each make three attempts, one logical request can reach the provider 27 times, and 100 clients turn into 2,700 calls against a provider that is already failing.",
    },
    {
      type: "code",
      language: "python",
      code: `import contextlib


class Layer:
    """Calls the layer below, retrying up to attempts times in total."""

    def __init__(self, below, attempts):
        self.below, self.attempts = below, attempts

    def call(self):
        for _ in range(self.attempts):
            try:
                return self.below.call()
            except TimeoutError:
                continue
        raise TimeoutError


class Provider:
    def __init__(self):
        self.calls = 0

    def call(self):
        self.calls += 1
        raise TimeoutError  # a persistent timeout at the bottom


def stack(attempts_per_layer):
    provider = Provider()
    top = provider
    for attempts in attempts_per_layer:  # propagation service, API, client
        top = Layer(top, attempts)
    return top, provider


def calls_for(clients, attempts_per_layer):
    top, provider = stack(attempts_per_layer)
    for _ in range(clients):
        with contextlib.suppress(TimeoutError):
            top.call()
    return provider.calls


def test_retries_multiply_across_layers():
    assert calls_for(1, [3, 3, 3]) == 27
    assert calls_for(100, [3, 3, 3]) == 2_700


def test_retry_at_one_deliberate_boundary():
    assert calls_for(100, [3, 1, 1]) == 300  # only the layer nearest the provider retries`,
      explanation:
        "The provider times out on every call, and each layer retries whatever the layer below raised. Three layers of three attempts give 27 calls per request. Retrying at one deliberate boundary (here, only the layer next to the provider) gives 300 calls for 100 clients instead of 2,700. Combine that with propagated deadlines, backoff with jitter, and a shared retry budget, and never retry operations that are not safe to repeat.",
    },

    // 2. Hedging
    {
      type: "text",
      content:
        "2. Hedged requests (recap). Slow Is Not Down introduced hedging: if a replica has not answered within a short delay, ask a second one, and use whichever succeeds first. The brief's two additions are the test's assertions: the losing request must be cancelled or cleaned up, and the extra volume must be measured, because hedging trades capacity for tail latency.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio


async def hedged(replicas, hedge_after):
    """Ask the first replica; if it is slow, ask the second; first success wins."""
    first = asyncio.create_task(replicas[0]())
    done, _ = await asyncio.wait({first}, timeout=hedge_after)
    if done and not first.exception():
        return first.result(), 1
    second = asyncio.create_task(replicas[1]())
    pending = {first, second} - done
    try:
        while pending:
            done, pending = await asyncio.wait(pending, return_when=asyncio.FIRST_COMPLETED)
            for task in done:
                if not task.exception():
                    return task.result(), 2
        raise ConnectionError("every replica failed")
    finally:
        for task in pending:
            task.cancel()  # clean up the loser
        await asyncio.gather(*pending, return_exceptions=True)


def test_hedge_wins_and_the_slow_request_is_cancelled():
    cancelled = []

    async def slow_a():
        try:
            await asyncio.sleep(3600)
        except asyncio.CancelledError:
            cancelled.append("A")
            raise

    async def fast_b():
        await asyncio.sleep(0.01)
        return "forecast from B"

    result, requests_sent = asyncio.run(hedged([slow_a, fast_b], hedge_after=0.02))
    assert result == "forecast from B"
    assert requests_sent == 2 and cancelled == ["A"]  # measure the extra volume, too


def test_no_hedge_when_the_first_replica_is_fast():
    async def fast():
        return "ok"

    assert asyncio.run(hedged([fast, fast], hedge_after=0.02)) == ("ok", 1)`,
      explanation:
        "Replica A hangs, so after 20 ms the hedge goes to B, which answers. The finally clause cancels A and waits for it to finish cancelling, and the function reports that two requests were sent. When the first replica answers in time, no hedge is sent at all. Hedge reads only: a hedged write runs twice unless it is idempotent.",
    },

    // 3. Tenant fairness
    {
      type: "text",
      content:
        "3. Fairness across tenants. A global concurrency limit protects the service but says nothing about who gets the capacity. With 20 slots, tenant A's 100 waiting requests, and tenant B's 2, B's requests start only after A's requests have been through the slots. A per-tenant limit below the global one always leaves room for someone else. Other options are weighted fair queues, reserved capacity per tenant, and per-tenant token buckets at admission.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from collections import defaultdict


async def b_waits_behind(per_tenant_limit):
    """How many of A's requests start before B's first one does?"""
    global_slots = asyncio.Semaphore(20)
    tenant_slots = defaultdict(lambda: asyncio.Semaphore(per_tenant_limit))
    finish, started = asyncio.Event(), []

    async def request(tenant):
        async with tenant_slots[tenant], global_slots:
            started.append(tenant)
            await finish.wait()

    tasks = [asyncio.create_task(request("A")) for _ in range(100)]
    await asyncio.sleep(0)
    tasks += [asyncio.create_task(request("B")) for _ in range(2)]
    for _ in range(5):
        await asyncio.sleep(0)
    finish.set()  # let everything drain, in the order the semaphores allow
    await asyncio.gather(*tasks)
    return started.index("B")


def test_a_global_limit_alone_lets_one_tenant_take_every_slot():
    assert asyncio.run(b_waits_behind(per_tenant_limit=1000)) >= 20


def test_a_per_tenant_limit_keeps_room_for_others():
    assert asyncio.run(b_waits_behind(per_tenant_limit=15)) == 15  # B starts right away`,
      explanation:
        "A sends 100 requests, then B sends 2, all behind a global semaphore of 20. With only the global limit, at least 20 of A's requests start before B's first one, and in a real queue B would wait for A's backlog. With a per-tenant limit of 15, A can never hold more than 15 slots, so B's first request starts as soon as A's fifteenth has: right away. Measure B's queue wait and latency while A stays saturated; that is the number a fairness test asserts on.",
    },

    // 4. wait_for vs timeout
    {
      type: "text",
      content:
        "4. asyncio.wait_for() vs asyncio.timeout(). wait_for() bounds one awaitable; timeout() bounds a whole block, so several steps share one budget. Both work by cancelling the work in progress, so both are only as prompt as that work's response to cancellation.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import time

import pytest


async def step(seconds):
    await asyncio.sleep(seconds)
    return seconds


def test_wait_for_bounds_one_awaitable():
    async def scenario():
        return await asyncio.wait_for(step(0.01), timeout=1.0)

    assert asyncio.run(scenario()) == 0.01


def test_timeout_bounds_the_whole_block():
    async def scenario():
        async with asyncio.timeout(0.1):
            await step(0.07)  # most of the budget
            await step(0.07)  # cannot extend it

    with pytest.raises(TimeoutError):
        asyncio.run(scenario())


def test_slow_cleanup_overruns_the_timeout():
    async def stubborn():
        try:
            await asyncio.sleep(3600)
        except asyncio.CancelledError:
            await asyncio.sleep(0.2)  # cleanup that takes its time
            raise

    async def scenario():
        started = time.monotonic()
        with pytest.raises(TimeoutError):
            await asyncio.wait_for(stubborn(), timeout=0.05)
        return time.monotonic() - started

    assert asyncio.run(scenario()) >= 0.2  # four times the requested timeout`,
      explanation:
        "The second test is the brief's: the first step uses most of a 0.1 s budget, and the second cannot extend it. The third shows the warning: a coroutine whose cancellation handler takes 0.2 s to clean up makes a 0.05 s wait_for() take four times as long. Keep cancellation handlers short, or bound the cleanup itself.",
    },

    // 5. deque
    {
      type: "text",
      content:
        "5. collections.deque for round-robin. The Success Nobody Heard About used deque as a buffer. It is also the natural structure for taking turns: popleft() and append() are O(1), where list.pop(0) shifts every remaining element. deque is only a data structure, though; coroutines that need to wait for work still need an asyncio.Queue.",
    },
    {
      type: "code",
      language: "python",
      code: `from collections import deque


def test_popleft_is_fifo():
    queue = deque(["event-a", "event-b"])
    queue.append("event-c")
    assert queue.popleft() == "event-a"
    assert list(queue) == ["event-b", "event-c"]


def test_every_tenant_gets_a_turn_before_the_first_repeats():
    tenants = deque(["A", "B", "C"])

    def next_tenant():
        tenants.rotate(-1)  # same as append(popleft())
        return tenants[-1]

    turns = [next_tenant() for _ in range(6)]
    assert turns == ["A", "B", "C", "A", "B", "C"]`,
      explanation:
        "rotate(-1) moves the front tenant to the back, so each tenant gets exactly one turn before the first repeats, which is the property to test. The graded challenge builds on this: one FIFO queue per tenant and a rotation of tenants with waiting work.",
    },

    // 6. Priority starvation
    {
      type: "text",
      content:
        "6. Starvation in priority queues. A priority queue decides who goes first; it does not promise that everyone goes eventually. Under a steady stream of urgent work, a routine job can wait forever. Aging fixes this: a job's effective priority improves the longer it waits, so every job is eventually served within a waiting-time bound you can test.",
    },
    {
      type: "code",
      language: "python",
      code: `import heapq
import itertools


class AgingQueue:
    """Lower number = more urgent. Waiting lowers a job's effective priority."""

    def __init__(self, clock, aging_per_s):
        self.clock, self.aging_per_s = clock, aging_per_s
        self.jobs, self.counter = [], itertools.count()

    def put(self, priority, job):
        self.jobs.append((priority, self.clock(), next(self.counter), job))

    def get(self):
        now = self.clock()

        def effective(entry):
            priority, queued_at, order, _ = entry
            return (priority - self.aging_per_s * (now - queued_at), order)

        best = min(self.jobs, key=effective)
        self.jobs.remove(best)
        return best[3]


def serve(get, put, seconds):
    """One job per second; a new urgent job arrives every second."""
    served = []
    for second in range(seconds):
        put(0, f"urgent-{second}")
        served.append(get())
        clock.now += 1
    return served


class Clock:
    now = 0.0

    def __call__(self):
        return self.now


clock = Clock()


def test_plain_priority_queue_starves_routine_work():
    clock.now = 0.0
    heap, order = [], itertools.count()
    heapq.heappush(heap, (10, next(order), "routine"))
    served = serve(
        get=lambda: heapq.heappop(heap)[2],
        put=lambda p, job: heapq.heappush(heap, (p, next(order), job)),
        seconds=60,
    )
    assert "routine" not in served  # a minute of urgent traffic, and it never ran


def test_aging_serves_routine_work_within_its_slo():
    clock.now = 0.0
    queue = AgingQueue(clock, aging_per_s=1.0)
    queue.put(10, "routine")
    served = serve(queue.get, queue.put, seconds=60)
    assert served.index("routine") <= 11  # SLO: within about 10 s of waiting`,
      explanation:
        "One routine job (priority 10) and a new urgent job (priority 0) every second, with one job served per second. The plain heap serves only urgent jobs for a full minute. With aging at one priority level per second, the routine job overtakes fresh urgent jobs after about ten seconds. The injected clock makes the minute take no time at all. Reserved worker capacity and weighted scheduling are the other standard fixes.",
    },

    // 7. Deficit round-robin
    {
      type: "text",
      content:
        "7. Weighted fairness when jobs cost different amounts. The interview's follow-up asks whether round-robin is enough. It is not when jobs differ in cost: one turn each means a tenant whose jobs take 50 ms gets ten times the worker time of a tenant whose jobs take 5 ms. Deficit round-robin gives each tenant a quantum of credit per turn and runs jobs while the credit covers their cost, so tenants share work rather than turns.",
    },
    {
      type: "code",
      language: "python",
      code: `from collections import deque


def plain_round_robin(queues, budget):
    """One job per turn, whatever it costs."""
    work, order = {t: 0 for t in queues}, deque(queues)
    while budget > 0 and any(queues.values()):
        tenant = order[0]
        order.rotate(-1)
        if queues[tenant]:
            cost = queues[tenant].popleft()
            work[tenant] += cost
            budget -= cost
    return work


def deficit_round_robin(queues, budget, quantum=10):
    """Each turn adds quantum units of credit; a job runs when credit covers its cost."""
    work, credit, order = {t: 0 for t in queues}, {t: 0 for t in queues}, deque(queues)
    while budget > 0 and any(queues.values()):
        tenant = order[0]
        order.rotate(-1)
        if not queues[tenant]:
            credit[tenant] = 0  # idle tenants do not bank credit
            continue
        credit[tenant] += quantum
        while queues[tenant] and queues[tenant][0] <= credit[tenant]:
            cost = queues[tenant].popleft()
            credit[tenant] -= cost
            work[tenant] += cost
            budget -= cost
    return work


def workload():
    return {"A": deque([50] * 100), "B": deque([5] * 1000)}  # A's jobs cost 10 times more


def test_round_robin_by_job_gives_heavy_jobs_most_of_the_time():
    work = plain_round_robin(workload(), budget=5_500)
    assert work["A"] >= 9 * work["B"]


def test_deficit_round_robin_shares_the_work_evenly():
    work = deficit_round_robin(workload(), budget=5_500)
    assert abs(work["A"] - work["B"]) <= 50  # within one of A's jobs`,
      explanation:
        "With plain round-robin, A's expensive jobs get at least nine times B's share of the 5,500 units of work. With deficit round-robin and a quantum of 10, A's 50-unit job runs every fifth turn and B runs two 5-unit jobs per turn, so both end within one job of each other. Idle tenants lose their credit, so nobody can save up a burst. A weight per tenant is just a different quantum.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: The Noisy Neighbor, a graded challenge in the Proving Grounds. Build a FairScheduler with one FIFO queue per tenant and a deque rotation of tenants that have waiting jobs, plus the brief's bonus as a requirement: a per-tenant in-flight limit, released by done(). Public tests: one tenant's jobs run in order, three tenants alternate, tenant B gets the second turn despite A's 100 jobs, tenants leave the rotation when empty and rejoin at the back exactly once, and a tenant at its limit is skipped until one of its jobs finishes. A hidden test compares your scheduler with the specification over thousands of random operations.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus (not graded): run three asyncio workers that take jobs from the scheduler, with a global limit of three and a per-tenant limit of two, and measure each tenant's queue wait under the 100-to-1 workload. Then replace round-robin with the deficit round-robin from section 7 and compare.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: Your API has a global concurrency limit of 50. One large customer sends 500 requests per second, and smaller customers see severe latency. What do you do? First measure concurrency, queue wait, rejections, and latency per tenant: the global limit protects the infrastructure but not fair access. Add tenant-aware admission or scheduling, such as per-tenant concurrency limits under the global one, with bounded queue waits and controlled rejections for excess traffic. Then load-test with asymmetric tenants and check that the heavy one cannot starve the rest. Is round-robin enough? Not if job costs differ: weighted fair scheduling or per-tenant resource budgets share actual work, not just turns.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Reliability is not just keeping the system alive; it is keeping it useful for everyone sharing it. Retries, hedging, and priorities each help locally, so bound them and measure who pays for them.",
    },
  ],
  simulationId: "sim-noisy-neighbor-01",
  quizId: "quiz-noisy-neighbor-01",
  codingChallengeId: "challenge-noisy-neighbor",
  tags: [
    "fairness",
    "multi-tenancy",
    "scheduling",
    "retries",
    "hedging",
    "asyncio",
    "starvation",
  ],
  published: true,
  version: 1,
});
