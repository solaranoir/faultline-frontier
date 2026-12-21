import { LessonSchema } from "../../schemas/lesson";

/**
 * Daily Engineering Brief, Edition 2 (October 17, 2026). Issue #11.
 * Rewritten in issue 325 as the cumulative lab after its topics moved to four
 * lessons; the slug and every activity id are kept so saved progress stays.
 */
export const deadlinesAndConcurrencyLesson = LessonSchema.parse({
  id: "lesson-deadlines-and-concurrency-01",
  slug: "deadlines-and-concurrency",
  title: "Last Dispatch: Building a Resilient Async Client",
  summary:
    "The dispatch desk builds each rider's travel brief from five services, under one deadline and one concurrency limit. Combine deadlines, limits, per-dependency timeouts, request-scoped context and partial results into one client, define its contract precisely, and prove it with tests.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 40,
  codingChallengeId: "challenge-last-dispatch",
  learningObjectives: [
    "Define a client's contract: queueing, timeout classification, exception handling, cancellation and return value",
    "Combine a shared deadline, a shared concurrency limit and per-dependency timeouts so each does its own job",
    "Carry a request ID through concurrent calls with contextvars and restore the caller's context",
    "Return partial results while separating timeouts, dependency failures and bugs",
    "Design a test suite that proves each part of the contract deterministically",
  ],
  prerequisites: [
    "Out of Time: Racing the Deadline",
    "Hold Your Horses: Concurrency Limits",
    "Controlled Demolition: Fault Injection",
    "ContextVars: Trace the Outlaws",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Every evening the dispatch desk at Fort Ledger builds a travel brief for each rider from five services: Weather, Rail, Stage, Telegraph and the Sheriff's notices. The desk promises an answer within one second. The services share a small outbound connection pool, so no more than two calls may be in flight at once. Some services are slower than others, and any of them can fail. A brief with four of the five sections is still useful; a brief that arrives after the rider has left is not. This lab builds that client from the mechanisms of the last four lessons, and spends most of its effort on proving it behaves.",
    },
    {
      type: "text",
      content:
        "1. Write the contract first. A client that combines several mechanisms fails in confusing ways unless every case is decided in advance. Decide five things. Queueing: one shared limit of two; extra calls wait, and the wait counts against the deadline. Timeout classification: a call that runs out of its own timeout, or out of the shared deadline, is reported as timed out, and a service whose turn comes after the deadline is not called at all. Exceptions: ConnectionError means the dependency failed, and is reported, not raised; any other exception is a bug in our code or theirs, cancels the remaining calls and reaches the caller. Cancellation: if the caller is cancelled, every call is cancelled with it. Return value: a report with results by service, plus the lists of services that timed out and that failed, in a stable order.",
    },
    {
      type: "text",
      content:
        "2. A refresher on request-scoped context. A ContextVar holds one value per execution context. Each asyncio task starts with a copy of the context of the code that created it, so a request ID set before the tasks are created is visible inside every one of them, and a value a task sets doesn't leak into its siblings or its caller. Set the request ID with a token, and reset it in a finally so the caller's own value comes back however the work ends. ContextVars: Trace the Outlaws covers this in depth; here it is one line at the start and one in a finally.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextvars import ContextVar

request_id: ContextVar[str] = ContextVar("request_id", default="-")

async def service(name):
    return f"{name} saw {request_id.get()}"

async def main():
    token = request_id.set("REQ-41")
    try:
        async with asyncio.TaskGroup() as group:
            tasks = [group.create_task(service(n)) for n in ("rail", "stage")]
    finally:
        request_id.reset(token)
    print([t.result() for t in tasks])  # ['rail saw REQ-41', 'stage saw REQ-41']
    print("after:", request_id.get())  # after: -

asyncio.run(main())`,
      explanation:
        "Executable. The tasks copy the context when they are created, so both see REQ-41; resetting the token restores the default for whatever runs after. The context doesn't cross a network call: send the ID in a header and set it again on the other side.",
    },
    {
      type: "text",
      content:
        "3. How the pieces fit. Each mechanism answers a different question, so each sits in a different place. The deadline answers \"how long may the whole request take?\": compute it once, before any task starts, from the event loop's monotonic clock. The concurrency limit answers \"how many calls may run at once?\": one semaphore, shared by every call. The per-dependency timeout answers \"how long is this service allowed?\": Telegraph might get 300 ms and Rail the full default. Inside the semaphore, a call runs for the smaller of its own timeout and what is left of the deadline; if nothing is left when its turn comes, it isn't called. The TaskGroup supplies structured concurrency: a bug in one call cancels the others, and the caller's cancellation reaches all of them.",
    },
    {
      type: "code",
      language: "python",
      code: `async def one(name, call):
    async with permits:                      # the shared limit: queue here
        remaining = cutoff - loop.time()     # the shared deadline, monotonic
        if remaining <= 0:
            outcomes[name] = "timed_out"     # its turn came too late: not called
            return
        try:
            async with asyncio.timeout(min(timeouts.get(name, default), remaining)):
                outcomes[name] = ("ok", await call())
        except TimeoutError:
            outcomes[name] = "timed_out"
        except ConnectionError:
            outcomes[name] = "failed"
        # Anything else is a bug: it leaves the TaskGroup, which cancels the rest.`,
      explanation:
        "Illustrative: the core of one call, with the setup left out (permits, cutoff, loop, outcomes and timeouts come from the enclosing fetch_all). Notice what is not caught: CancelledError and unexpected exceptions pass straight through.",
    },
    {
      type: "text",
      content:
        "4. Partial results and what they mean. Returning four sections out of five is only safe if the caller can tell what is missing and why. Keep three outcomes apart. Timed out: the service may be healthy but slow, and a retry later may succeed. Failed: the dependency refused or dropped the connection. Missing because of a bug: never; a bug is raised, not reported as a missing section, because a report that quietly drops sections hides the defect. Order the lists by the order services were given, so tests and logs are stable.",
    },
    {
      type: "text",
      content:
        "5. Testing is the main activity. Each clause of the contract gets a test, and every test is deterministic. Use fake services that record what they saw (call count, the request ID, whether they were cancelled) and that either answer, raise, hang on an event that is never set, or wait on an event the test controls. Prove the limit with explicit signals: wait for two services to enter, check a third doesn't, release one, and wait for exactly one more. Prove the deadline with a hanging first service, a limit of one and a short deadline: the services still queued must time out without being called. Prove the per-dependency timeout, the failure report, bug propagation with sibling cancellation, caller cancellation, and request-ID restoration, each in its own test. Keep real waits to tens of milliseconds and every bound generous.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import time

from dispatch import fetch_all  # your client


class Service:
    def __init__(self, result=None, hang=False):
        self.result, self.hang, self.calls = result, hang, 0

    async def __call__(self):
        self.calls += 1
        if self.hang:
            await asyncio.Event().wait()
        return self.result


def test_queued_services_time_out_without_being_called():
    services = {"slow": Service(hang=True), "next": Service("a"), "last": Service("b")}
    started = time.monotonic()
    report = asyncio.run(fetch_all(services, request="R", deadline=0.1, limit=1, default_timeout=5.0))
    assert report.timed_out == ["slow", "next", "last"]
    assert services["next"].calls == 0 and services["last"].calls == 0
    assert time.monotonic() - started < 1.0


def test_one_slow_dependency_does_not_sink_the_brief():
    services = {"weather": Service("sun"), "stage": Service(hang=True), "rail": Service("on time")}
    report = asyncio.run(
        fetch_all(services, request="R", deadline=2.0, limit=3, timeouts={"stage": 0.05}, default_timeout=2.0)
    )
    assert report.results == {"weather": "sun", "rail": "on time"}
    assert report.timed_out == ["stage"]`,
      explanation:
        "Illustrative: it imports your fetch_all from dispatch.py. Both tests finish in about 100 ms. The first proves that queueing counts against the deadline; the second proves a per-dependency timeout produces a partial result.",
    },
    {
      type: "text",
      content:
        "6. Optional extension: read your own dispatches. The Sheriff's notices come from a store with a primary and a lagging replica. If the desk also lets a rider post a notice, make the brief that follows show it: track the version the rider's session wrote and read the primary until the replica has it, as in Word Travels Slow. Test it with the replica held behind on purpose, asserting immediately rather than polling.",
    },
    {
      type: "text",
      content:
        "7. Interview: what is the difference between a timeout, a deadline, a concurrency limit, a rate limiter and a circuit breaker? A timeout bounds how long one operation waits (abort a call after 300 ms). A deadline bounds the whole request across every call and retry (answer within one second). A concurrency limit bounds how many operations run at once (two outbound calls), whatever their rate. A rate limiter bounds how often requests are made or accepted (100 per minute). A circuit breaker stops calling a dependency that keeps failing, for a while, so it can recover. A strong answer adds how they combine: the breaker decides whether to call at all, the limit decides when, the timeout and the deadline decide for how long, and the rate limiter keeps the total within a quota. Bulkheads (separate limits per dependency) stop one slow service from taking every permit.",
    },
    {
      type: "text",
      content:
        "8. The Proving Grounds (optional). Build fetch_all() to the contract in section 1. The tests check every clause: results and request IDs, the shared limit, per-dependency timeouts, a deadline that covers queueing, failures reported, bugs that cancel the rest, and caller cancellation that restores the request ID. It is optional, like the warm-up it replaces, so completing this lesson doesn't depend on it.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Concurrency is not capacity, and a fast answer is not always a complete one. Decide how much work runs, how long it may take and what the caller gets when part of it fails, write that down, and prove each decision with a test.",
    },
  ],
  simulationId: "sim-deadlines-and-concurrency-01",
  quizId: "quiz-deadlines-and-concurrency-01",
  tags: ["deadlines", "concurrency", "timeouts", "contextvars", "partial-results", "asyncio", "pytest"],
  published: true,
  version: 2,
});
