import { LessonSchema } from "../../schemas/lesson";

/** Issue 338: the functools.partial and exception chaining sections of Correct at the Boundary, expanded. */
export const configuredCallablesAndErrorsLesson = LessonSchema.parse({
  id: "lesson-configured-callables-and-errors",
  slug: "configured-callables-and-errors",
  title: "Tools of the Trade: Configured Callables and Exception Translation",
  summary:
    "One handler sent a database file path to API clients; another replaced every failure with \"provider failed\" and threw the cause away. Configure adapters with functools.partial instead of copy-pasted wrappers, translate only the errors you mean to with the cause attached, and keep diagnostics in logs instead of responses.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-configured-callables-and-errors",
  estimatedMinutes: 37,
  learningObjectives: [
    "Bind arguments with functools.partial, override keywords at call time, and test configured callables by behavior",
    "Choose between partial, closures, lambdas and small classes, and avoid late binding in loops",
    "Build a configured provider adapter with injected transport and settings",
    "Explain explicit causes, implicit context, re-raising and from None, and read the attributes each one sets",
    "Translate narrowly to service-level errors without catching bugs or cancellations, and keep diagnostics out of public responses",
    "Time every outcome of a call, including business failures, timeouts and cancellation, with an injected clock and recorder that can never break the call",
  ],
  prerequisites: ["When the Posse Falls Apart: ExceptionGroup and except*"],
  content: [
    {
      type: "text",
      content:
        "The forecast service talks to three solar data providers, and each call site had its own hand-written wrapper with its own copy of the URL and timeout. When the timeouts were tightened, two of the three wrappers were missed. In the same week, a client reported that a 500 response contained sqlite3.OperationalError: database is locked, raised in a database module, with the server's file path in it. A second handler had the opposite problem: it caught every exception and raised ProviderError(\"provider failed\"), so the logs never said which provider, or why. Two small Python techniques fix all three: configured callables, and exception translation that keeps its cause.",
    },
    {
      type: "text",
      content:
        "1. functools.partial: binding arguments. partial(func, *args, **kwargs) returns a new callable that calls func with those arguments already supplied, plus whatever you pass at call time. It separates the behavior (the function) from the configuration (the bound arguments), without a wrapper function for each configuration. A partial exposes what it bound as .func, .args and .keywords.",
    },
    {
      type: "code",
      language: "python",
      code: `from functools import partial


def signal_loss(frequency_mhz: float, distance_km: float, environment_factor: float) -> float:
    # Illustrative arithmetic only. This is NOT a radio propagation model:
    # real path loss is logarithmic and depends on terrain, ionosphere and more.
    return frequency_mhz * distance_km * environment_factor


urban_loss = partial(signal_loss, environment_factor=1.5)
rural_loss = partial(signal_loss, environment_factor=1.1)

print(urban_loss(14.2, 100))                          # same as signal_loss(14.2, 100, environment_factor=1.5)
print(urban_loss.func is signal_loss, urban_loss.args, urban_loss.keywords)
print(urban_loss(14.2, 100, environment_factor=2.0))  # a call-time keyword wins

fixed_frequency = partial(signal_loss, 14.2)          # binds the first positional argument
print(fixed_frequency(100, 1.5))
try:
    fixed_frequency(100, 1.5, frequency_mhz=7.0)
except TypeError as error:
    print(error)                                      # got multiple values for argument 'frequency_mhz'`,
      explanation:
        "Executable. It prints 2130.0, then True () {'environment_factor': 1.5}, then 2840.0 for the override, then 2130.0, then the TypeError. Bound keywords can be overridden at call time; bound positional arguments cannot, because the call's own arguments are appended after them. Prefer binding by keyword when callers may need to override.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "signal_loss is deliberately simple arithmetic so the binding is easy to follow. It is not a physical model of radio propagation and must not be used to estimate real signal loss.",
    },
    {
      type: "text",
      content:
        "2. Test behavior, not configuration. It is tempting to test a partial by inspecting it: assert urban_loss.keywords == {\"environment_factor\": 1.5}. That test passes as long as the partial was written a particular way, and fails if someone rewrites it as a closure with identical behavior. Test what callers rely on instead: assert urban_loss(14.2, 100) == signal_loss(14.2, 100, 1.5). Test the underlying function thoroughly once, then check each configured callable with a call or two showing that it supplies the intended settings.",
    },
    {
      type: "text",
      content:
        "3. Alternatives to partial. A closure (a function that returns an inner function) does the same job and can add logic, such as validating the configuration once. A small class with __call__, or a frozen dataclass holding the settings with a method, is better when the configuration has several fields, needs a readable repr, or should be compared and logged. A lambda works for one-off use, but beware late binding in loops. A lambda looks up the variables it uses when it is called, not when it is created, so lambdas built in a loop all see the loop variable's last value. partial evaluates its arguments when it is created.",
    },
    {
      type: "code",
      language: "python",
      code: `from functools import partial


def signal_loss(frequency_mhz, distance_km, environment_factor):
    return frequency_mhz * distance_km * environment_factor


factors = {"urban": 3, "rural": 2}

lambdas = {name: (lambda f, d: signal_loss(f, d, factor)) for name, factor in factors.items()}
partials = {name: partial(signal_loss, environment_factor=factor) for name, factor in factors.items()}

print(lambdas["urban"](10, 10), partials["urban"](10, 10))   # 200 300: every lambda sees the last factor`,
      explanation:
        "Executable. The urban lambda uses factor 2, the rural value, because by the time it runs the loop has finished. The partial captured 3 when it was created. The lambda fix is a default argument (lambda f, d, factor=factor: ...), which is easy to forget, so partial is the safer default here.",
    },
    {
      type: "text",
      content:
        "4. A configured provider adapter. The forecast service's three copy-pasted wrappers become one general function and three configurations. fetch_json takes everything it needs as parameters: the transport that performs the HTTP call (injected, so tests can pass a fake), the base URL and the timeout. Each provider is a partial with its own settings, created once at startup. A single urgent call can still pass a tighter timeout.",
    },
    {
      type: "code",
      language: "python",
      code: `import json
from functools import partial


def fetch_json(transport, base_url: str, path: str, *, timeout: float = 2.0) -> dict:
    return json.loads(transport(base_url + path, timeout=timeout))


def fake_transport(url: str, *, timeout: float) -> bytes:
    print(f"GET {url} (timeout {timeout} s)")
    return b'{"kp_index": 4.3}'


primary = partial(fetch_json, fake_transport, "https://solar.example", timeout=0.8)
backup = partial(fetch_json, fake_transport, "https://backup.example", timeout=5.0)

print(primary("/readings/latest"))
print(backup("/readings/latest"))
print(primary("/readings/latest", timeout=0.2))      # one urgent call, tighter timeout`,
      explanation:
        "Executable. Changing a timeout now means changing one configuration line. In production the transport would wrap an HTTP client. This fetch_json still lets every error escape untranslated; sections 6 and 7 fix that.",
    },
    {
      type: "text",
      content:
        "5. Exception chaining: cause and context. When code raises an exception while handling another, Python links the two. raise New(...) from exc sets New's __cause__ to exc: an explicit statement that exc caused it, shown in tracebacks as \"The above exception was the direct cause of the following exception\". Raising inside an except block without from still sets __context__ to the exception being handled: an implicit link, shown as \"During handling of the above exception, another exception occurred\", which usually reads like a bug in the handler. raise New(...) from None hides the context in tracebacks by setting __suppress_context__, though __context__ is still recorded. A bare raise inside an except block re-raises the same exception object unchanged, for a handler that only logs or cleans up.",
    },
    {
      type: "code",
      language: "python",
      code: `class DataProviderError(Exception):
    pass


def explicit():
    try:
        raise ConnectionError("connect to 10.0.0.7:8443 refused")
    except ConnectionError as exc:
        raise DataProviderError("solar data unavailable") from exc


def implicit():
    try:
        raise ConnectionError("connect to 10.0.0.7:8443 refused")
    except ConnectionError:
        raise DataProviderError("solar data unavailable")       # no "from"


def suppressed():
    try:
        raise KeyError("kp_index")
    except KeyError:
        raise DataProviderError("reading has no kp_index") from None


for scenario in (explicit, implicit, suppressed):
    try:
        scenario()
    except DataProviderError as error:
        print(f"{scenario.__name__:10} cause={error.__cause__!r} "
              f"context={error.__context__!r} suppress={error.__suppress_context__}")`,
      explanation:
        "Executable. explicit has both cause and context, with the context suppressed in favor of the cause. implicit has only a context. suppressed has a context that tracebacks will not show. Use from exc when translating, and from None only when the original would genuinely mislead the reader, for example a KeyError from your own lookup that you have already described precisely.",
    },
    {
      type: "text",
      content:
        "6. Translate narrowly. Translation turns low-level failures into errors that mean something at your service's level: ProviderUnavailable instead of ConnectionError. Catch only the exceptions that mean that thing. A ConnectionError or TimeoutError from the transport means the provider is unavailable. A JSONDecodeError from parsing its body means its response is invalid. Do not wrap the whole function in except Exception. A TypeError from a bug in your code, or a ValueError raised by the transport itself, would then be reported as a provider outage, which sends the on-call engineer to the wrong team. Keep each try block around the one operation whose failures you are translating. Never translate CancelledError or KeyboardInterrupt. They are BaseExceptions so that ordinary handlers miss them (No Taking It Back), and a cancelled request is not a provider failure.",
    },
    {
      type: "text",
      content:
        "7. Translation and the tools around it. Narrow, typed errors make the rest of the course's machinery work. A circuit breaker (Circuit Breaker Recovery) should count ProviderUnavailable toward opening, but not a 400 caused by your own bad request, or a bug: classifying by exception type is how it tells them apart. In a TaskGroup (TaskGroup: The Posse Stays Together), each failed child's translated error becomes a leaf of the ExceptionGroup, and except* ProviderUnavailable (When the Posse Falls Apart) can handle every unavailable provider at once while letting bugs propagate. Chaining keeps each leaf's original cause for the logs.",
    },
    {
      type: "text",
      content:
        "8. Diagnostics belong in logs, not responses. A public error response tells the client what kind of failure happened and how to refer to it: a status code, a stable error type, a human-readable title, and a request ID. It does not contain exception messages, causes, hosts, file paths or SQL, which help attackers and confuse clients. Put the diagnostics in the server's log instead: logger.exception records the full chained traceback, and including the request ID lets support find it from the client's report.",
    },
    {
      type: "code",
      language: "python",
      code: `import io
import json
import logging

log_output = io.StringIO()
logging.basicConfig(stream=log_output, level=logging.ERROR, format="%(levelname)s %(message)s")
logger = logging.getLogger("forecast")


class ProviderUnavailable(Exception):
    pass


class ProviderResponseInvalid(Exception):
    pass


def fetch_kp(transport) -> float:
    try:
        body = transport()
    except (ConnectionError, TimeoutError) as exc:          # only what "unreachable" means
        raise ProviderUnavailable("solar data provider unreachable") from exc
    try:
        return json.loads(body)["kp_index"]
    except (json.JSONDecodeError, KeyError) as exc:          # only what "unreadable" means
        raise ProviderResponseInvalid("solar data response unreadable") from exc


def handle(request_id: str, transport) -> tuple[int, dict]:
    try:
        return 200, {"kp_index": fetch_kp(transport), "request_id": request_id}
    except ProviderUnavailable:
        logger.exception("request %s: provider unavailable", request_id)   # full chain, server side
        return 503, {"type": "provider-unavailable", "request_id": request_id}
    except ProviderResponseInvalid:
        logger.exception("request %s: provider response invalid", request_id)
        return 502, {"type": "provider-response-invalid", "request_id": request_id}


def refused():
    raise ConnectionError("connect to 10.0.0.7:8443 refused")


print(handle("req-7", lambda: b'{"kp_index": 4.3}'))   # (200, {...})
print(handle("req-8", refused))                        # (503, {...}): no host in the response
print(handle("req-9", lambda: b"<html>"))              # (502, {...})
print("10.0.0.7" in log_output.getvalue())             # True: the cause is in the server log
print("direct cause" in log_output.getvalue())         # True: both tracebacks, chained

try:
    handle("req-10", lambda: None.decode())            # a bug, not a provider failure
except AttributeError as bug:
    print("bug propagated:", bug)`,
      explanation:
        "Executable. Clients get a status, a type and a request ID; the log gets the host and both chained tracebacks. The bug in the last call is not translated, so it surfaces as a 500 from the framework and is investigated as a bug.",
    },
    {
      type: "text",
      content:
        "9. Timing Every Outcome. A decorator factory is a configured callable too: timed(record, clock) binds where measurements go and which clock reads time, and returns the decorator. Decide what you are measuring before you measure it. The boundary here is the wrapped call, from entering the wrapper until it returns or raises, including time spent awaiting; it does not include time a request waited before the call. Measure elapsed time with time.perf_counter(), a monotonic clock, not CPU time with time.process_time(): a call that waits two seconds on the network uses almost no CPU, and the user still waited two seconds. Then label how each call ended. A returned value can be a business failure (a declined charge) that is not an exception. A TimeoutError is its own outcome, because it says the caller gave up, not that the dependency answered no. Cancellation is labelled and re-raised, so it still propagates. Two subtleties: a task cancelled before the wrapper starts records nothing, because no call happened; and a call cancelled while it waits on a thread (to_thread) may still be running there, so 'cancelled' means the caller stopped waiting, not that the work stopped. Inject the recorder and the clock, so tests own both and nothing global is shared between tests. Never let the recorder change what the caller sees, and bound its buffer, counting what it drops, so a slow metrics backend cannot grow memory without limit or lose data silently.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import functools
import time
from collections import deque


class BoundedRecorder:
    """Keeps the newest \`capacity\` records and counts what it had to drop."""

    def __init__(self, capacity: int = 1000):
        self.records = deque(maxlen=capacity)
        self.dropped = 0

    def __call__(self, name: str, outcome: str, seconds: float) -> None:
        if len(self.records) == self.records.maxlen:
            self.dropped += 1                    # visible, so a full buffer is not silent
        self.records.append((name, outcome, seconds))


def timed(record, clock=time.perf_counter, failed=lambda result: False):
    """Decorator factory: time an async function and label each call's outcome.

    record and clock are injected, so each test has its own and nothing is global.
    failed(result) says whether a returned value is a business failure.
    """
    def decorate(fn):
        @functools.wraps(fn)
        async def wrapper(*args, **kwargs):
            start, outcome = clock(), "error"
            try:
                result = await fn(*args, **kwargs)
                outcome = "rejected" if failed(result) else "ok"
                return result
            except TimeoutError:
                outcome = "timeout"
                raise
            except asyncio.CancelledError:
                outcome = "cancelled"
                raise
            finally:
                try:
                    record(fn.__name__, outcome, clock() - start)
                except Exception:
                    pass  # metrics must never change what the caller sees
        return wrapper
    return decorate`,
      explanation:
        "timed() is configured once with a recorder, a clock and a rule for business failures. The finally block records every outcome; a recorder that raises is ignored there, so the caller still gets the original result or exception. BoundedRecorder keeps the newest records and counts the ones it dropped.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import time

import pytest
from timing import BoundedRecorder, timed


class FakeClock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now


def make(record, clock):
    @timed(record, clock, failed=lambda result: result == "declined")
    async def charge(amount, *, gate=None, fail=None, cost=0.0):
        clock.now += cost
        if gate is not None:
            await gate.wait()            # explicit synchronization, not a sleep
        if fail is not None:
            raise fail
        return "declined" if amount > 100 else "approved"
    return charge


def test_each_outcome_gets_its_own_label():
    clock, recorder = FakeClock(), BoundedRecorder()
    charge = make(recorder, clock)

    async def scenario():
        await charge(50, cost=0.040)
        await charge(500, cost=0.030)                                  # returned, but a failure
        with pytest.raises(ConnectionError):
            await charge(50, cost=2.0, fail=ConnectionError("reset"))
        with pytest.raises(TimeoutError):
            await charge(50, cost=5.0, fail=TimeoutError())

    asyncio.run(scenario())
    assert list(recorder.records) == [
        ("charge", "ok", pytest.approx(0.040)),
        ("charge", "rejected", pytest.approx(0.030)),
        ("charge", "error", pytest.approx(2.0)),
        ("charge", "timeout", pytest.approx(5.0)),
    ]


def test_cancellation_is_timed_and_still_propagates():
    clock, recorder = FakeClock(), BoundedRecorder()
    charge = make(recorder, clock)

    async def scenario():
        gate = asyncio.Event()
        task = asyncio.create_task(charge(50, gate=gate, cost=0.5))
        await asyncio.sleep(0)            # the call is now waiting on the gate
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

    asyncio.run(scenario())
    assert list(recorder.records) == [("charge", "cancelled", pytest.approx(0.5))]


def test_cancelled_before_it_started_records_nothing():
    clock, recorder = FakeClock(), BoundedRecorder()
    charge = make(recorder, clock)

    async def scenario():
        task = asyncio.create_task(charge(50))
        task.cancel()                     # before the wrapper ever ran
        with pytest.raises(asyncio.CancelledError):
            await task

    asyncio.run(scenario())
    assert list(recorder.records) == []   # no call, so no measurement


def test_a_broken_recorder_changes_nothing_the_caller_sees():
    def broken(*record):
        raise RuntimeError("metrics backend down")

    clock = FakeClock()
    charge = make(broken, clock)

    async def scenario():
        assert await charge(50) == "approved"
        with pytest.raises(ConnectionError):
            await charge(50, fail=ConnectionError("reset"))
        gate = asyncio.Event()
        task = asyncio.create_task(charge(50, gate=gate))
        await asyncio.sleep(0)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

    asyncio.run(scenario())


def test_a_full_buffer_counts_what_it_drops():
    recorder = BoundedRecorder(capacity=2)
    for i in range(5):
        recorder("charge", "ok", i)
    assert [seconds for _, _, seconds in recorder.records] == [3, 4]
    assert recorder.dropped == 3


def test_elapsed_time_is_not_cpu_time():
    start_wall, start_cpu = time.perf_counter(), time.process_time()
    asyncio.run(asyncio.sleep(0.05))     # waiting costs wall time, almost no CPU
    assert time.perf_counter() - start_wall >= 0.045
    assert time.process_time() - start_cpu < 0.045`,
      explanation:
        "A FakeClock that the wrapped function advances makes every duration exact. The cancellation test holds the call on an asyncio.Event and cancels it once it is waiting, so the test never depends on how long a sleep takes. The broken-recorder test runs a success, a failure and a cancellation, and each still reaches the caller unchanged. The last test is a demonstration rather than a unit test: it uses the real clocks to show that waiting costs elapsed time but almost no CPU time.",
    },
    {
      type: "text",
      content:
        "10. Debrief. functools.partial binds configuration to behavior, keywords stay overridable, and partial avoids the late-binding trap of lambdas in loops. Test configured callables by what they do, not by how they were built. Translate low-level errors into service-level ones with raise ... from, so the cause survives, and catch only the exceptions that mean what you are translating to. Bugs, cancellations and interrupts pass through. Typed errors let breakers, task groups and except* classify failures. Public responses carry a type and a request ID; logs carry the chain. The Observation Correction Service lab puts all five lessons together at one endpoint. A timing decorator is configured the same way: inject the clock and the recorder, label every outcome, and never let measurement change the result.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Translate errors to the caller's level without hiding what really happened. The caller needs to know what kind of failure it was; whoever investigates it needs to know why.",
    },
  ],
  simulationId: "sim-configured-callables-and-errors",
  quizId: "quiz-configured-callables-and-errors",
  tags: ["functools", "partial", "exceptions", "error-handling", "logging", "python"],
  published: true,
  version: 1,
});
