import { LessonSchema } from "../../schemas/lesson";

export const contextVarsLesson = LessonSchema.parse({
  id: "lesson-context-vars",
  slug: "context-vars",
  title: "ContextVars: Trace the Outlaws",
  summary:
    "Carry request-scoped data like trace IDs through concurrent async code without passing it through every function.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-context-vars",
  estimatedMinutes: 35,
  learningObjectives: [
    "Isolate request-scoped values across concurrent asyncio tasks",
    "Set and reset a ContextVar safely with tokens",
    "Explain how context flows into tasks and to_thread calls",
    "Propagate trace context explicitly across service boundaries",
  ],
  prerequisites: ["Python 3.9+", "async/await fundamentals"],
  content: [
    {
      type: "text",
      content:
        "Trackers follow a rider by the marks they leave. The outpost's services handle hundreds of requests at once, and their log lines interleave, so every line must carry the trace ID of the request that wrote it, or nobody can follow one rider's trail through the logs. Passing the ID as an argument through every function, including ones that only log, is noisy and easy to break. A module-level global looks like the shortcut, but it holds one value for the whole process, and concurrent requests overwrite each other's. This lesson needs Python 3.9 or later.",
    },
    {
      type: "code",
      language: "python",
      code: `# Complete example. Two requests overlap: B starts while A waits.
import asyncio
from contextvars import ContextVar

current_trace = "-"                         # one value for the process
trace_id = ContextVar("trace_id", default="-")


async def with_global(name, my_turn, next_turn):
    global current_trace
    current_trace = name
    next_turn.set()                         # let the other request run
    await my_turn.wait()
    return current_trace                    # whoever wrote last wins


async def with_contextvar(name, my_turn, next_turn):
    trace_id.set(name)                      # this task's copy only
    next_turn.set()
    await my_turn.wait()
    return trace_id.get()


async def overlap(handler):
    a_turn, b_turn = asyncio.Event(), asyncio.Event()
    a = asyncio.create_task(handler("A-101", a_turn, b_turn))
    await b_turn.wait()                     # A has set its value
    b = asyncio.create_task(handler("B-202", b_turn, a_turn))
    return await asyncio.gather(a, b)


if __name__ == "__main__":
    print(asyncio.run(overlap(with_global)))      # ['B-202', 'B-202']
    print(asyncio.run(overlap(with_contextvar)))  # ['A-101', 'B-202']`,
      explanation:
        "Complete and deterministic. Events force the overlap: request A sets its ID and waits, B starts and sets its own, then A reads. With the global, A reads B's ID, so A's log lines would be blamed on B. With a ContextVar, each task reads its own.",
    },
    {
      type: "text",
      content:
        "1. The basic API. A ContextVar is a variable whose value depends on the context that reads it. A Context is a mapping from ContextVars to values; asyncio runs every task inside one. Setting a ContextVar creates a binding: it maps the variable to a value in the current context. get() returns the current binding, or the default when there is none. set(value) creates a new binding and returns a token, which records the binding it replaced. reset(token) restores that previous binding: the value from before this set(), which is not necessarily the default.",
    },
    {
      type: "code",
      language: "python",
      code: `from contextvars import ContextVar

trace_id = ContextVar("trace_id", default="-")

print(trace_id.get())               # "-": nothing bound, so the default

outer = trace_id.set("A-101")       # bind; set() returns a token
print(trace_id.get())               # "A-101"

inner = trace_id.set("A-101/retry") # a nested scope rebinds it
print(trace_id.get())               # "A-101/retry"

trace_id.reset(inner)               # back to the binding before inner
print(trace_id.get())               # "A-101", not the default

trace_id.reset(outer)
print(trace_id.get())               # "-"`,
      explanation:
        "Complete. Nested scopes stack: resetting the inner token brings back A-101, the outer value, and only resetting the outer token returns to the default. A token works once, and only in the context that created it: reusing it raises RuntimeError, and using it in another context raises ValueError. So whoever calls set() owns the token and must reset it, normally in a finally block.",
    },
    {
      type: "text",
      content:
        "2. How context flows into tasks. When you create a task with asyncio.create_task() or gather(), the task gets a copy of the creator's context, taken at that moment: a value the creator sets afterwards is invisible to the task, and a value the task sets is invisible to the creator. That copy is what keeps concurrent requests apart. Awaiting a coroutine directly is different: no task is created, so the coroutine runs in the caller's own context and sees its latest values, and anything it sets without resetting stays set for the caller. The copy isolates bindings, not objects. A list or dict stored in a ContextVar is shared by every task that inherited it, so mutating it in a child changes the parent's too. Store immutable values such as strings, or set a new object instead of mutating the old one.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextvars import ContextVar

trace_id = ContextVar("trace_id", default="-")


async def child():
    return trace_id.get()


async def main():
    trace_id.set("A-101")
    task = asyncio.create_task(child())  # context copied right here
    trace_id.set("A-102")                # too late for that task
    print(await task)                    # "A-101"
    print(await child())                 # "A-102": same context, no copy

asyncio.run(main())`,
      explanation:
        "Complete. The task captured A-101 when it was created; the later set() didn't reach it. The direct await ran in main's own context and saw A-102.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Reset in finally whenever the code that sets a value doesn't have a fresh context to itself. A handler running in its own task cannot leak into other tasks. But middleware that handles requests one after another in the same task keeps whatever it set for the next request, and a function run with loop.run_in_executor on a pool thread runs in that thread's own context, so a value it sets is still there for the next job on the thread. to_thread copies the caller's context for each call and doesn't leak this way.",
    },
    {
      type: "text",
      content:
        "3. Worker threads. asyncio.to_thread copies the caller's context into the worker for every call, as the previous lesson showed, so a blocking function sees the request's trace ID. loop.run_in_executor does not: the function sees the worker thread's context, usually just the defaults. To carry context into a pool you manage, copy it with contextvars.copy_context() and run the function inside the copy. Either way the worker has a copy, so a value it sets never reaches the awaiting coroutine.",
    },
    {
      type: "code",
      language: "python",
      code: `from contextvars import ContextVar

# One variable for the whole service; every module imports this one.
trace_id = ContextVar("trace_id", default="-")`,
      explanation:
        "Complete. The service defines trace_id once, in its own module; every later example imports it, so they all read and write the same variable.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import contextvars
from concurrent.futures import ThreadPoolExecutor

from tracing import trace_id

ledger_pool = ThreadPoolExecutor(max_workers=4)


def blocking_lookup(account):
    # Runs in a worker thread; logs need the caller's trace ID.
    return f"{trace_id.get()}: {account}"


async def via_to_thread(account):
    # to_thread copies the current context for every call.
    return await asyncio.to_thread(blocking_lookup, account)


async def via_own_pool(account):
    # run_in_executor does not: the worker would see its own
    # context. Copy it and run the function inside the copy.
    loop = asyncio.get_running_loop()
    ctx = contextvars.copy_context()
    return await loop.run_in_executor(
        ledger_pool, ctx.run, blocking_lookup, account
    )`,
      explanation:
        "Complete. Both functions give blocking_lookup the caller's trace ID. ctx.run(func, *args) calls func inside the copied context; the copy is taken when via_own_pool runs, so it carries the request's current values.",
    },
    {
      type: "text",
      content:
        "4. Logging with the trace ID, and when to use ContextVars. The payoff is a logging filter that stamps every record with the current trace ID, so no function has to pass the ID around just to log it. ContextVars suit values that describe the current request and that many layers read but few change: trace and request IDs, the caller's locale, a deadline. They don't suit things a function needs to do its job, such as a database connection or an account number: hiding those in context makes the dependency invisible and the function hard to test. Pass those as arguments.",
    },
    {
      type: "code",
      language: "python",
      code: `import logging

from tracing import trace_id


class TraceFilter(logging.Filter):
    """Stamps every record with the current trace ID."""

    def filter(self, record):
        record.trace_id = trace_id.get()
        return True


handler = logging.StreamHandler()
handler.addFilter(TraceFilter())
handler.setFormatter(
    logging.Formatter("%(trace_id)s %(levelname)s %(message)s")
)
log = logging.getLogger("outpost")
log.addHandler(handler)
log.setLevel(logging.INFO)`,
      explanation:
        "Complete. Log inside a request and the line starts with its trace ID; log outside one and it starts with '-'.",
    },
    {
      type: "text",
      content:
        "5. Crossing service boundaries. A ContextVar exists only inside one process. To follow a request into another service, the sender copies the ID into an HTTP header and the receiver sets its own ContextVar from it. To follow work through a queue, put the ID in the message's metadata beside the payload, and have the consumer set it around processing. The names mean different things. A request ID names one request to one service. A correlation ID ties together all the work done for one user action, across services. A trace ID does the same job inside a tracing system, where each unit of work in the trace also gets a span ID. In production, the W3C Trace Context standard defines the traceparent header for this, and OpenTelemetry implements it on top of ContextVars. An incoming ID comes from outside, so validate it before you trust it: accept only a short ID in an expected format, and replace anything else, so a caller can't inject newlines into your logs or flood them with huge values.",
    },
    {
      type: "code",
      language: "python",
      code: `import re
import uuid

from tracing import trace_id

HEADER = "X-Trace-ID"
VALID = re.compile(r"[A-Za-z0-9-]{1,64}")


def outgoing_headers():
    """Sender: copy the trace ID into a header for the next service."""
    current = trace_id.get()
    return {} if current == "-" else {HEADER: current}


def incoming_trace(headers):
    """Receiver: trust the header only if it looks like an ID."""
    sent = headers.get(HEADER, "")
    if VALID.fullmatch(sent):
        return sent
    return uuid.uuid4().hex                  # missing or junk: start fresh


async def serve(headers, handler):
    token = trace_id.set(incoming_trace(headers))
    try:
        return await handler()
    finally:
        trace_id.reset(token)


def to_message(payload):
    """A queue message carries the ID in metadata, beside the payload."""
    return {"meta": {"trace_id": trace_id.get()}, "payload": payload}


async def consume(message, process):
    token = trace_id.set(message["meta"]["trace_id"])
    try:
        return await process(message["payload"])
    finally:
        trace_id.reset(token)`,
      explanation:
        "Complete. serve() is the receiver: it accepts a valid X-Trace-ID or starts a fresh one, and resets in finally. outgoing_headers() is the sender. to_message() and consume() carry the ID through a queue in message metadata.",
    },
    {
      type: "text",
      content:
        "6. Testing context. A common test runs two requests concurrently and then checks that trace_id is back to its default in the parent. That proves nothing about cleanup: gather runs each request in its own task, so the parent's value never changed, with or without reset. Test restoration in the same task, with an outer value that isn't the default, so a reset to the default fails too. The suite below forms a matrix over the objectives: concurrent isolation, using Events so both requests are provably in flight at once; restoration after success, an exception and cancellation; worker threads seeing the caller's ID; a worker's rebinding staying in the worker; and the header and message contracts, including a junk header being replaced. Every wait is bounded, so a broken implementation fails quickly instead of hanging.",
    },
    {
      type: "code",
      language: "python",
      code: `# Deterministic: Events force the overlap, and every wait is bounded.
import asyncio

import pytest

from boundary import HEADER, consume, outgoing_headers, serve, to_message
from threads import via_own_pool, via_to_thread
from tracing import trace_id

LIMIT = 1.0


def test_concurrent_requests_keep_their_own_ids():
    async def scenario():
        both_set = asyncio.Event()
        seen = {}

        async def handler():
            mine = trace_id.get()
            if len(seen) == 1:
                both_set.set()               # the second request is in
            seen[mine] = None
            await asyncio.wait_for(both_set.wait(), LIMIT)
            return trace_id.get()            # still mine after the overlap

        return await asyncio.gather(
            serve({HEADER: "A-101"}, handler),
            serve({HEADER: "B-202"}, handler),
        )
    assert asyncio.run(scenario()) == ["A-101", "B-202"]


def test_reset_restores_the_outer_binding_not_the_default():
    async def scenario():
        trace_id.set("outer")                # not the default
        async def handler():
            return trace_id.get()
        inside = await serve({HEADER: "A-101"}, handler)  # same task
        return inside, trace_id.get()
    assert asyncio.run(scenario()) == ("A-101", "outer")


def test_reset_runs_when_the_handler_raises():
    async def scenario():
        trace_id.set("outer")
        async def fails():
            raise ValueError("bad claim")
        with pytest.raises(ValueError):
            await serve({HEADER: "A-101"}, fails)
        return trace_id.get()
    assert asyncio.run(scenario()) == "outer"


def test_reset_runs_when_the_handler_is_cancelled():
    async def scenario():
        trace_id.set("outer")
        entered, never = asyncio.Event(), asyncio.Event()
        async def stuck():
            entered.set()
            await never.wait()
        # Same task, so the outer binding is what the reset must restore.
        async def request():
            try:
                await serve({HEADER: "A-101"}, stuck)
            except asyncio.CancelledError:
                return trace_id.get()
        task = asyncio.ensure_future(request())
        await asyncio.wait_for(entered.wait(), LIMIT)
        task.cancel()
        return await asyncio.wait_for(task, LIMIT)
    assert asyncio.run(scenario()) == "outer"


def test_worker_threads_see_the_callers_id():
    async def scenario():
        trace_id.set("A-101")
        return (await asyncio.wait_for(via_to_thread("acct"), LIMIT),
                await asyncio.wait_for(via_own_pool("acct"), LIMIT))
    assert asyncio.run(scenario()) == ("A-101: acct", "A-101: acct")


def test_worker_rebinding_does_not_reach_the_awaiter():
    def rebind():
        trace_id.set("changed in worker")
        return trace_id.get()

    async def scenario():
        trace_id.set("A-101")
        inside = await asyncio.wait_for(asyncio.to_thread(rebind), LIMIT)
        return inside, trace_id.get()
    assert asyncio.run(scenario()) == ("changed in worker", "A-101")


def test_the_id_crosses_the_boundary_and_bad_ids_are_replaced():
    async def scenario():
        async def handler():
            return outgoing_headers()
        sent = await serve({HEADER: "A-101"}, handler)
        junk = await serve({HEADER: "x\\r\\nSet-Cookie: a"}, handler)
        outside = outgoing_headers()
        return sent, junk, outside
    sent, junk, outside = asyncio.run(scenario())
    assert sent == {HEADER: "A-101"}         # forwarded as received
    assert junk[HEADER] != "x\\r\\nSet-Cookie: a"   # replaced, not echoed
    assert outside == {}                     # no request, no header


def test_the_id_travels_in_message_metadata():
    async def scenario():
        token = trace_id.set("A-101")
        message = to_message({"plot": 7})    # enqueued inside a request
        trace_id.reset(token)
        async def process(payload):
            return trace_id.get(), payload
        return await consume(message, process), trace_id.get()
    assert asyncio.run(scenario()) == (("A-101", {"plot": 7}), "-")`,
      explanation:
        "Deterministic pytest tests. Each fails when its behavior is broken: removing the reset, resetting to the default instead of the token, dropping copy_context, skipping validation, ignoring message metadata, and running the two requests one after another all fail a test. Python 3.9+.",
    },
    {
      type: "text",
      content:
        "7. Debrief. A global holds one value for every request; a ContextVar holds one per context. set() returns a token, and reset(token) in finally restores the previous binding, not the default. Tasks copy their creator's context when they are created; direct awaits share it; and copies isolate bindings, not mutable objects. to_thread carries context into threads, run_in_executor needs copy_context, and nothing a worker sets comes back. Across services and queues, context doesn't travel on its own: carry the ID in headers or message metadata, and validate it on arrival.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Context is local. Inside a process, give every request its own binding and restore it on the way out; across a boundary, carry the ID yourself.",
    },
  ],
  simulationId: "sim-context-vars",
  quizId: "quiz-context-vars",
  tags: ["contextvars", "asyncio", "observability", "tracing"],
  published: true,
});
