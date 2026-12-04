import { LessonSchema } from "../../schemas/lesson";

/** Distributed Systems & Python Daily, November 20. Issue #46. */
export const greenDashboardLesson = LessonSchema.parse({
  id: "lesson-green-dashboard-01",
  slug: "green-dashboard",
  title: "The Green Dashboard Incident: Percentiles, Burn Rates, and Traces That Survive Queues",
  summary:
    "A dashboard can show a healthy average while users wait seconds. Measure the tail with an explicit percentile convention, measure from when work was due, alert on how fast the error budget burns over two windows, carry trace context through queues, time every outcome with perf_counter, and keep mocks honest with autospec.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 40,
  learningObjectives: [
    "Show how a mean and even a p95 can hide a breach that percent-over-threshold reveals",
    "State a percentile convention and handle samples too small for it",
    "Compute an error-budget burn rate and page only when short and long windows agree",
    "Carry trace context across a queue with a traceparent header, without sensitive data",
    "Record latency for success, failure, and cancellation without letting metrics break requests",
    "Use autospec so a mock rejects calls the real method would reject",
  ],
  prerequisites: [
    "Measured Reactions: Adaptive Limits, Retry Budgets, and Honest Load Tests",
    "Correct at the Boundary: Lost Updates, Traces, and Contracts",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Outpost's status page has been green all week: average latency 72 ms, availability 99.99% for the month. Support has forty tickets saying the app freezes. Both are true. The dashboard measures what is easy to measure, and the users are living in the part it leaves out. Today: measurements that capture the failures people actually feel.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Coordinated omission, where a closed-loop load test stops sending while it waits and so hides a stall, was taught in Measured Reactions. The graded challenge below has you compute open-loop latency yourself.",
    },

    // 1. Percentiles
    {
      type: "text",
      content:
        "1. The average hides the tail. One hundred requests: ninety at 20 ms, five at 80, four at 500, one at 3 seconds. The mean is 72 ms and even p95 is about 101 ms, both comfortably under a 200 ms objective, yet five requests in a hundred broke it. Report percentiles and the share over the threshold, and say which percentile method you use, because the same data gives different answers under different conventions.",
    },
    {
      type: "code",
      language: "python",
      code: `import statistics
import sys

import pytest

LATENCIES_MS = [20] * 90 + [80] * 5 + [500] * 4 + [3000]


def percentile(values, q):
    return statistics.quantiles(values, n=100, method="inclusive")[round(q * 100) - 1]


def test_the_average_looks_healthy_and_the_tail_does_not():
    assert statistics.fmean(LATENCIES_MS) == 72.0
    assert percentile(LATENCIES_MS, 0.50) == 20.0
    assert percentile(LATENCIES_MS, 0.95) == pytest.approx(101.0)  # still under 200 ms
    assert percentile(LATENCIES_MS, 0.99) == pytest.approx(525.0)
    over = sum(1 for ms in LATENCIES_MS if ms > 200)
    assert over / len(LATENCIES_MS) == 0.05  # one request in twenty breaks the SLO


def test_the_convention_changes_the_answer():
    inclusive = statistics.quantiles(LATENCIES_MS, n=100, method="inclusive")[94]
    exclusive = statistics.quantiles(LATENCIES_MS, n=100, method="exclusive")[94]
    assert (inclusive, exclusive) == pytest.approx((101.0, 479.0))  # same data, same "p95"


def test_one_sample_depends_on_the_python_version():
    if sys.version_info < (3, 13):
        with pytest.raises(statistics.StatisticsError):  # 3.12: needs two data points
            statistics.quantiles([42], n=4, method="inclusive")
    else:
        assert statistics.quantiles([42], n=4, method="inclusive") == [42, 42, 42]`,
      explanation:
        "Inclusive and exclusive interpolation disagree by almost 400 ms at p95 here, because the 95th percentile falls right at the edge between 80 ms and 500 ms. Pick one convention and write it down. Small samples need care too: Python 3.12 refuses quantiles() for a single value, and 3.13 and later return it. In production, aggregate with histograms over many requests rather than computing percentiles from a handful.",
    },

    // 2. Burn rate
    {
      type: "text",
      content:
        "2. Error-budget burn rate. A 99.9% success objective allows 0.1% of requests to fail. If 2% are failing right now, the budget is burning twenty times faster than it can afford: a month of budget would be gone in a day and a half. Monthly availability barely moves during a bad hour, so alert on burn rate instead, and require two windows to agree: a short one (is it happening now?) and a long one (is it more than a blip?).",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

SLO = 0.999
BUDGET = 1 - SLO  # 0.1% of requests may fail


def burn_rate(total, failures):
    return (failures / total) / BUDGET


def test_two_percent_failures_burn_the_budget_twenty_times_too_fast():
    assert burn_rate(10_000, 200) == pytest.approx(20.0)
    days_left = 30 / burn_rate(10_000, 200)
    assert days_left == pytest.approx(1.5)  # a month of budget gone in a day and a half


def test_the_monthly_number_still_looks_fine():
    month = 30 * 24 * 60 * 10  # ten requests a minute
    bad_hour = 60 * 10
    failures = int(bad_hour * 0.02)  # the last hour: 2% failing
    assert 1 - failures / month == pytest.approx(0.99997, abs=1e-5)  # the dashboard is green


def should_page(short, long, threshold=14.4):
    return burn_rate(*short) >= threshold and burn_rate(*long) >= threshold


def test_short_and_long_windows_together():
    assert should_page(short=(1_000, 20), long=(12_000, 200))  # burning now and for an hour
    assert not should_page(short=(1_000, 20), long=(12_000, 30))  # a five-minute blip
    assert not should_page(short=(1_000, 0), long=(12_000, 200))  # already recovered`,
      explanation:
        "200 failures in 10,000 is a 20x burn. A full hour at 2% still leaves the month at 99.997%, which is why the dashboard stayed green. The two-window rule pages for a sustained burn and stays quiet for a five-minute spike or an incident that has already recovered. 14.4 is a common threshold: at that rate, 2% of a 30-day budget burns in one hour.",
    },

    // 3. Trace continuity
    {
      type: "text",
      content:
        "3. Trace continuity across a queue. A request publishes an event, and a worker processes it later in another process. Trace context does not cross that gap by itself; put it in the message, as a W3C traceparent header, and continue the trace from it in the worker. Copy business identifiers such as an order ID onto spans, and keep personal data out of span attributes. When one consumer span handles many messages, use links to each producer instead of a single parent.",
    },
    {
      type: "code",
      language: "python",
      code: `import contextvars
import queue
import secrets

CURRENT = contextvars.ContextVar("current_span", default=None)
SPANS = []
SENSITIVE = {"email", "card_number"}


def start_span(name, parent=None, links=(), **attributes):
    parent = parent if parent is not None else CURRENT.get()
    span = {
        "name": name,
        "trace_id": parent["trace_id"] if parent else secrets.token_hex(16),
        "span_id": secrets.token_hex(8),
        "parent_id": parent["span_id"] if parent else None,
        "links": list(links),
        "attributes": {k: v for k, v in attributes.items() if k not in SENSITIVE},
    }
    SPANS.append(span)
    return span


def traceparent(span):  # the W3C Trace Context header format
    return f"00-{span['trace_id']}-{span['span_id']}-01"


def parse_traceparent(header):
    _, trace_id, span_id, _ = header.split("-")
    return {"trace_id": trace_id, "span_id": span_id}


def handle_request(broker, order_id, email):
    span = start_span("POST /orders", order_id=order_id, email=email)
    token = CURRENT.set(span)
    try:
        publish = start_span("publish order.created", order_id=order_id)
        broker.put({"headers": {"traceparent": traceparent(publish)}, "order_id": order_id})
    finally:
        CURRENT.reset(token)


def worker(broker):
    message = broker.get()
    remote = parse_traceparent(message["headers"]["traceparent"])
    start_span("process order.created", parent=remote, order_id=message["order_id"])


def test_the_worker_span_joins_the_request_trace():
    SPANS.clear()
    broker = queue.Queue()
    handle_request(broker, "ord-7", email="ada@example.com")
    worker(broker)  # runs later, elsewhere: the context travels in the message
    request, publish, process = SPANS
    assert request["trace_id"] == publish["trace_id"] == process["trace_id"]
    assert publish["parent_id"] == request["span_id"]
    assert process["parent_id"] == publish["span_id"]
    assert all(s["attributes"]["order_id"] == "ord-7" for s in SPANS)
    assert all("email" not in s["attributes"] for s in SPANS)


def test_a_batch_consumer_links_instead_of_parenting():
    SPANS.clear()
    producers = [start_span(f"publish {i}") for i in range(3)]
    batch = start_span("process batch", links=[{"trace_id": p["trace_id"]} for p in producers])
    assert batch["parent_id"] is None and len(batch["links"]) == 3  # one span, many causes`,
      explanation:
        "The worker parses traceparent, and its span shares the request's trace ID with the publish span as its parent. The email address passed to the request handler never reaches a span. In production, OpenTelemetry's propagators inject and extract this header for you; the test is what proves it survives your queue.",
    },

    // 4. perf_counter
    {
      type: "text",
      content:
        "4. time.perf_counter() for timing. It is a monotonic, high-resolution clock, so it never jumps when the wall clock is adjusted. Measure in a finally block so errors and cancellations are timed too: the slowest requests are often the ones that fail or time out. And never let recording a metric break the request it measures.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import contextlib
import time
from functools import wraps

import pytest

RECORDED = []


def record_latency(name, seconds, outcome):
    RECORDED.append((name, outcome, seconds))


def timed(fn):
    @wraps(fn)
    async def wrapper(*args, **kwargs):
        start = time.perf_counter()
        outcome = "error"
        try:
            result = await fn(*args, **kwargs)
            outcome = "ok"
            return result
        except asyncio.CancelledError:
            outcome = "cancelled"
            raise
        finally:
            with contextlib.suppress(Exception):  # metrics must never break the request
                record_latency(fn.__name__, time.perf_counter() - start, outcome)

    return wrapper


@timed
async def lookup(delay, fail=False):
    await asyncio.sleep(delay)
    if fail:
        raise ConnectionError("upstream reset")
    return "ok"


def test_success_errors_and_cancellation_are_all_recorded():
    RECORDED.clear()

    async def scenario():
        await lookup(0.01)
        with pytest.raises(ConnectionError):
            await lookup(0.01, fail=True)
        task = asyncio.create_task(lookup(1))
        await asyncio.sleep(0.02)
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task

    asyncio.run(scenario())
    assert [(name, outcome) for name, outcome, _ in RECORDED] == [
        ("lookup", "ok"), ("lookup", "error"), ("lookup", "cancelled"),
    ]
    assert all(seconds >= 0.009 for _, _, seconds in RECORDED)


def test_a_broken_recorder_does_not_fail_the_request(monkeypatch):
    def broken(*args):
        raise RuntimeError("metrics backend down")

    monkeypatch.setitem(globals(), "record_latency", broken)
    assert asyncio.run(lookup(0)) == "ok"`,
      explanation:
        "Three calls, three recordings, each labelled ok, error, or cancelled. CancelledError is re-raised after it is labelled, so cancellation still works. In the second test the recorder itself fails, and the request still succeeds.",
    },

    // 5. autospec
    {
      type: "text",
      content:
        "5. patch.object(..., autospec=True). A plain mock accepts any call, so a test can pass while production would raise TypeError. autospec copies the real signature onto the mock.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from unittest.mock import patch

import pytest


class PaymentGateway:
    async def charge(self, account_id: str, amount: int):
        raise RuntimeError("would call the real gateway")


async def process_payment(gateway):
    await gateway.charge("acct-123", 500)


async def buggy_payment(gateway):
    await gateway.charge("acct-123")  # the amount was dropped in a refactor


def test_autospec_checks_the_call():
    with patch.object(PaymentGateway, "charge", autospec=True) as charge:
        gateway = PaymentGateway()
        asyncio.run(process_payment(gateway))
        charge.assert_awaited_once_with(gateway, "acct-123", 500)


def test_autospec_rejects_a_call_the_real_method_would_reject():
    with (
        patch.object(PaymentGateway, "charge", autospec=True),
        pytest.raises(TypeError, match="amount"),
    ):
        asyncio.run(buggy_payment(PaymentGateway()))


def test_a_plain_mock_accepts_it_silently():
    with patch.object(PaymentGateway, "charge") as charge:
        asyncio.run(buggy_payment(PaymentGateway()))
        charge.assert_awaited_once()  # the test passes; production would fail`,
      explanation:
        "A refactor dropped the amount argument. With autospec, the test fails with TypeError, just as production would. With a plain mock, the test passes. autospec checks the shape of the call, not its meaning, so contract tests against the real dependency are still worth having.",
    },

    // Lab
    {
      type: "text",
      content:
        "15-MINUTE LAB: The Green Dashboard Incident, a graded challenge in the Proving Grounds. Implement summarize(latencies_ms, threshold_ms) with the inclusive percentile convention, open_loop_latencies(service_times_ms, interval_ms), burn_rate(total, failures, slo), and should_page(short_window, long_window). Public tests: the brief's dataset (mean 72 ms, p95 101, p99 525, 5% over 200); empty, single, all-fast, and exactly-at-threshold inputs; percentile boundaries; a two-second stall that a closed loop hides and an open loop shows; and burn rates with two windows. A hidden test compares randomized datasets with a reference model.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus (not graded): build FastAPI middleware that records each request's duration and status in a histogram (fixed buckets in milliseconds), expose it at /metrics, and test that both successful and failing requests are counted.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: Average latency is 70 ms and availability is 99.99%, but users report freezes. How do you investigate, and what would you change about monitoring? Look at the distribution, not the mean: p99, p99.9, and the share of requests over the objective, measured from when each request was due, not when the load generator got around to sending it. Check whether the failures are concentrated in time, which monthly availability averages away, and alert on error-budget burn rate over a short and a long window. Follow a slow request end to end with tracing, making sure context crosses queues, and confirm every outcome, including errors and cancellations, is being timed.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A healthy-looking dashboard is not evidence of a healthy system unless its measurements capture the failures users actually experience.",
    },
  ],
  simulationId: "sim-green-dashboard-01",
  quizId: "quiz-green-dashboard-01",
  codingChallengeId: "challenge-green-dashboard",
  tags: [
    "observability",
    "latency",
    "slo",
    "tracing",
    "testing",
    "statistics",
  ],
  published: true,
  version: 1,
});
