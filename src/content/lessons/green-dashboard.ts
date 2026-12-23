import { LessonSchema } from "../../schemas/lesson";

/** Distributed Systems & Python Daily, November 20 (issue 46). Refocused on measurement in issue 326. */
export const greenDashboardLesson = LessonSchema.parse({
  id: "lesson-green-dashboard-01",
  slug: "green-dashboard",
  title: "The Green Dashboard Incident: Measuring What Users Experience",
  summary:
    "The status page showed a 72 ms average and 99.99% availability while support collected forty tickets about freezes. Decide what you are measuring, read the tail with an explicit percentile convention, measure from when work was due rather than when it was sent, aggregate with histograms instead of averaged percentiles, and time every outcome.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-green-dashboard",
  estimatedMinutes: 50,
  learningObjectives: [
    "Define the population, window and boundary of a latency measurement, and tell an objective from a percentile summary",
    "Compute percentiles with a stated convention, including its edge cases, and explain why worker percentiles cannot be averaged",
    "Compute open-loop latency for a single first-come-first-served worker, and show how a closed-loop test hides a stall",
    "Use cumulative histogram buckets aligned with the objective, and merge them across workers",
    "Separate observed evidence from hypotheses when a dashboard and its users disagree",
  ],
  prerequisites: [
    "The Burning Ledger: Error Budgets and Multi-Window Alerting",
    "Follow the Freight: Trace Context Across Queues",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Outpost's status page has been green all week: average latency 72 ms, availability 99.99% for the month. Support has forty tickets saying the app freezes. Both are true. The dashboard measures what is easy to measure, and the users are living in the part it leaves out. Today: measurements that capture the failures people actually feel.",
    },
    {
      type: "text",
      content:
        "1. What exactly are we measuring? Every latency number has three choices behind it, and the dashboard never shows them. The population: all requests, or only successful ones, or only those that reached the application? A load balancer that times out a request after 30 seconds may never let the application record it. The window: the last five minutes, the last hour, the month? And the boundary: the time the server spent, or the time the user waited, including the network and any queue in front of the server? Separate two things the dashboard blurs. A latency objective is a target, such as 99% of requests under 200 ms over 28 days. A percentile is a summary of one window of data, such as p99 = 525 ms for the last hour. And decide whom you are counting: requests or people. If one batch job makes 90 fast calls and nine people each make one slow call, 9% of requests were slow but 90% of the people were.",
    },
    {
      type: "text",
      content:
        "2. The average hides the tail. The Outpost's last 100 requests: ninety took 20 ms, five took 80, four took 500, and one took 3 seconds. The mean is 72 ms and p95 is 101 ms, both comfortably under a 200 ms objective, yet five requests in a hundred broke it. Report percentiles and the share over the threshold, and say which percentile convention you use. This course uses inclusive linear interpolation: sort the n values, compute the rank r = (n - 1) × q, and interpolate between the values at positions floor(r) and ceil(r). For p95 of 100 values, r = 94.05: 5% of the way from the 95th value (80 ms) to the 96th (500 ms), which is 80 + 0.05 × 420 = 101 ms. The exclusive convention uses r = (n + 1) × q - 1 = 94.95 and gets 479 ms; nearest-rank takes the ceil(q × n)-th value itself, 80 ms. Same data, three p95s.",
    },
    {
      type: "code",
      language: "python",
      code: `import math
import random
import statistics

import pytest

LATENCIES_MS = [20] * 90 + [80] * 5 + [500] * 4 + [3000]  # the Outpost's last 100 requests


def percentile(values, q: float) -> float:
    """Inclusive (linear) interpolation: the same answer on every Python version."""
    if not values:
        raise ValueError("no values")
    if not 0 <= q <= 1:
        raise ValueError(f"q must be between 0 and 1, got {q}")
    ordered = sorted(values)                # never sort the caller's list in place
    rank = (len(ordered) - 1) * q           # a position between two values
    low, high = math.floor(rank), math.ceil(rank)
    return ordered[low] + (ordered[high] - ordered[low]) * (rank - low)


def nearest_rank(values, q: float):
    """The smallest value with at least q of the data at or below it: always a real sample."""
    ordered = sorted(values)
    return ordered[max(0, math.ceil(q * len(ordered)) - 1)]


def test_the_outpost_numbers():
    assert statistics.fmean(LATENCIES_MS) == 72.0
    assert percentile(LATENCIES_MS, 0.50) == 20.0
    assert percentile(LATENCIES_MS, 0.95) == pytest.approx(101.0)  # rank 94.05: 80 + 0.05 * 420
    assert percentile(LATENCIES_MS, 0.99) == pytest.approx(525.0)  # rank 98.01: 500 + 0.01 * 2500
    over = sum(1 for ms in LATENCIES_MS if ms > 200)
    assert 100 * over / len(LATENCIES_MS) == 5.0                   # five requests in a hundred


def test_three_conventions_three_answers():
    exclusive = statistics.quantiles(LATENCIES_MS, n=100, method="exclusive")[94]
    assert percentile(LATENCIES_MS, 0.95) == pytest.approx(101.0)  # inclusive
    assert exclusive == pytest.approx(479.0)                         # rank (n + 1) * q = 95.95
    assert nearest_rank(LATENCIES_MS, 0.95) == 80                    # the 95th value itself
    assert percentile(LATENCIES_MS, 0.95) == pytest.approx(
        statistics.quantiles(LATENCIES_MS, n=100, method="inclusive")[94])


def test_edges():
    assert percentile([42], 0.99) == 42                 # one value: every percentile is that value
    assert percentile([10, 20], 0.0) == 10              # p0 is the minimum
    assert percentile([10, 20], 1.0) == 20              # p100 is the maximum
    assert percentile([7] * 50, 0.99) == 7              # repeated values
    data = [30, 10, 20]
    percentile(data, 0.5)
    assert data == [30, 10, 20]
    for bad in ([], ):
        with pytest.raises(ValueError):
            percentile(bad, 0.5)
    with pytest.raises(ValueError):
        percentile([1, 2], 1.5)


def test_invariants_on_random_data():
    rng = random.Random(326)
    for _ in range(200):
        values = [rng.uniform(1, 3000) for _ in range(rng.randint(1, 80))]
        qs = [0.0, 0.5, 0.9, 0.95, 0.99, 1.0]
        ps = [percentile(values, q) for q in qs]
        assert ps == sorted(ps)                                     # never decreases with q
        assert ps[0] == min(values) and ps[-1] == max(values)
        shuffled = values[:]
        rng.shuffle(shuffled)
        assert [percentile(shuffled, q) for q in qs] == ps          # order of arrival is irrelevant`,
      explanation:
        "percentile() writes the inclusive convention out, so it gives the same answer on every Python version: statistics.quantiles refuses a single value on Python 3.12 and accepts it on 3.13. The edge cases are decisions, not accidents: an empty input is an error, one value is every percentile, p0 is the minimum and p100 the maximum. The last test checks invariants on random data instead of chosen answers: percentiles never decrease as q grows, p0 and p100 are the extremes, and the order of arrival does not matter.",
    },
    {
      type: "text",
      content:
        "3. Percentiles do not average, and small samples do not say much. Each worker can compute its own p99, but the fleet's p99 is not their average. A busy, healthy worker and a nearly idle one with ten stalled requests average to a p99 of about a second, while the fleet's real p99 is 40 ms. The reverse happens too, and nothing tells you which. To combine workers, combine their data: the raw samples, or histogram counts (section 5). Sample size limits what a percentile can mean as well: p99 and p99.9 of 100 requests are both decided by the two slowest, so neither says much about the next hundred.",
    },
    {
      type: "code",
      language: "python",
      code: `import statistics

import pytest
from test_ex1_percentiles import percentile


def test_averaging_worker_p99s_is_not_the_fleet_p99():
    worker_a = [20] * 980 + [40] * 20        # busy and healthy
    worker_b = [2000] * 10                   # ten requests, all stalled
    average_of_p99s = statistics.fmean([percentile(worker_a, 0.99), percentile(worker_b, 0.99)])
    fleet_p99 = percentile(worker_a + worker_b, 0.99)
    assert average_of_p99s == pytest.approx(1020.0)   # looks like a fleet in trouble
    assert fleet_p99 == pytest.approx(40.0)           # worker B is 1% of all requests: just past p99
    assert percentile(worker_a + worker_b, 0.995) == 2000


def test_request_weighted_and_user_weighted_answer_different_questions():
    # One user's batch job makes 90 fast calls; nine people each make one slow call.
    requests = [("batch", 20)] * 90 + [(f"user-{i}", 900) for i in range(9)]
    slow_requests = sum(ms > 200 for _, ms in requests) / len(requests)
    users = {}
    for user, ms in requests:
        users.setdefault(user, []).append(ms)
    users_with_a_slow_request = sum(any(ms > 200 for ms in calls) for calls in users.values()) / len(users)
    assert slow_requests == pytest.approx(0.0909, abs=1e-4)   # 9% of requests
    assert users_with_a_slow_request == pytest.approx(0.9)    # 90% of people`,
      explanation:
        "The first test shows the average of two p99s (1,020 ms) disagreeing with the fleet's p99 (40 ms) on the same requests. Worker B's ten stalled requests are 1% of the fleet's traffic, so they sit just past p99 and define p99.5. The second test counts the same traffic per request and per person, and gets 9% and 90%.",
    },
    {
      type: "text",
      content:
        "4. Measure from when the work was due. A closed-loop load test sends a request, waits for the answer, and then sends the next. An open-loop test sends requests on a schedule, whether or not earlier ones have finished, which is how independent users behave. The difference matters during a stall. Name the moments of one request: it is due (scheduled) at time d; it is dispatched; it starts service when the worker is free; it completes at time f. Service time is f minus the start; queueing delay is the start minus d; latency is f minus d. A closed-loop client measures only service time, because it never sends the requests it would have sent during the stall: this is coordinated omission. For one worker serving requests in order, the recurrence is: start(i) = max(due(i), finish(i - 1)) and finish(i) = start(i) + service(i). Worked example, one request due every 10 ms, service times 5, 100, 5 and 5 ms. Request 0: due 0, starts 0, finishes 5, latency 5. Request 1: due 10, starts 10, finishes 110, latency 100. Request 2: due 20, but the worker is busy until 110, so it starts at 110 and finishes at 115: latency 95, of which 90 was waiting. Request 3: due 30, starts 115, finishes 120, latency 90. A closed-loop client would have recorded 5, 100, 5, 5.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest
from test_ex1_percentiles import percentile


def timeline(service_ms, interval_ms):
    """One worker, first come first served. Request i is due at i * interval_ms.

    Returns (due, start, finish) for each request, in simulated milliseconds.
    """
    rows, free_at = [], 0.0
    for i, service in enumerate(service_ms):
        due = i * interval_ms
        start = max(due, free_at)       # wait if the worker is still busy
        free_at = start + service
        rows.append((due, start, free_at))
    return rows


def latencies(service_ms, interval_ms):
    return [finish - due for due, _, finish in timeline(service_ms, interval_ms)]


def service_only(service_ms, interval_ms):
    """The negative control: what a closed-loop client records. It is wrong."""
    return list(service_ms)


def test_the_worked_example():
    assert timeline([5, 100, 5, 5], 10) == [
        (0, 0, 5),        # no wait
        (10, 10, 110),    # the slow one
        (20, 110, 115),   # due at 20, waits 90 ms
        (30, 115, 120),   # due at 30, waits 85 ms
    ]
    assert latencies([5, 100, 5, 5], 10) == [5, 100, 95, 90]
    assert service_only([5, 100, 5, 5], 10) == [5, 100, 5, 5]   # the waiting is missing


def test_no_queueing_when_the_worker_keeps_up():
    assert latencies([5, 5, 5], 10) == [5, 5, 5]
    assert latencies([10, 10, 10], 10) == [10, 10, 10]   # exactly at capacity: no backlog builds
    assert latencies([], 10) == []


def test_the_two_second_stall():
    service = [10.0] * 300           # 10 ms each, one request due every 20 ms: half capacity
    service[100] = 2000.0            # one two-second pause
    measured = latencies(service, 20)
    assert percentile(service_only(service, 20), 0.99) < 100      # the closed loop sees one slow sample
    assert percentile(measured, 0.99) > 1500                       # the users saw a backlog
    assert measured[101] == pytest.approx(1990.0)                  # the backlog drains 10 ms per request
    assert sum(ms > 200 for ms in measured) == 180                 # the stall plus 179 queued behind it
    assert measured[-1] == 10.0                                    # and then recovery


def test_overload_never_recovers():
    measured = latencies([25.0] * 100, 20)       # each takes 25 ms; one is due every 20 ms
    assert measured[0] == 25.0
    assert measured[-1] == pytest.approx(25.0 + 99 * 5)   # 5 ms more waiting for every request


def test_offered_load_and_achieved_throughput():
    rows = timeline([25.0] * 100, 20)
    offered_per_s = 1000 / 20                       # 50 requests a second offered
    achieved_per_s = len(rows) / (rows[-1][2] / 1000)
    assert offered_per_s == 50 and achieved_per_s == pytest.approx(40.0)  # capacity, not demand`,
      explanation:
        "timeline() is the recurrence in simulated milliseconds: no sleeps, so it is exact and instant. service_only() is the negative control, what a closed loop records. The stall test is the brief's: requests due every 20 ms take 10 ms each, so the worker runs at half its capacity, and one request takes two seconds. About a hundred requests pile up behind it, and the backlog drains by 10 ms per request, so 180 requests exceed 200 ms before latency returns to 10 ms. The closed loop's p99 stays under 100 ms. When service takes longer than the interval, the backlog never drains: offered load (50 requests a second) exceeds what the worker achieves (40), and every request waits longer than the one before. A real load generator in that state either queues the excess, as here, or drops or fails to send it; either way, report the unsent requests instead of leaving them out.",
    },
    {
      type: "text",
      content:
        "5. Histograms: counts that add up. Production systems do not keep every latency sample. They count requests into buckets, and a monitoring system computes quantiles from the counts. Buckets are stored cumulatively: the 100 ms bucket counts every request at or under 100 ms, and the last bucket (+Inf) counts all of them. Three rules follow. A quantile from buckets is an estimate, interpolated within one bucket. Make the objective a bucket boundary, so the share over 200 ms is an exact count rather than an estimate. And histograms from different workers merge correctly by adding their counts, which percentiles never do. Use one unit consistently: this lesson and its challenge use milliseconds, while Prometheus-style metrics conventionally use seconds, with names ending in _seconds. Finally, keep labels on latency metrics few and bounded, such as the route template (/orders/{id}) and the status class, never a raw path or a user id: every distinct label value is a separate time series.",
    },
    {
      type: "code",
      language: "python",
      code: `import itertools

import pytest
from test_ex1_percentiles import LATENCIES_MS, percentile

BOUNDS_MS = [25, 50, 100, 200, 500, 1000, 5000]   # 200 ms is a bound: the objective is exact


def histogram(values):
    """Cumulative counts: buckets[i] counts values <= BOUNDS_MS[i]. The last bucket is +Inf."""
    counts = [sum(v <= bound for v in values) for bound in BOUNDS_MS]
    return counts + [len(values)]


def estimate(cumulative, q):
    """Approximate a quantile from bucket counts, interpolating inside one bucket."""
    target = q * cumulative[-1]
    lower_bound, below = 0.0, 0
    for bound, count in zip(BOUNDS_MS + [float("inf")], cumulative):
        if count >= target:
            if bound == float("inf"):
                return lower_bound               # beyond the last bound there is nothing to interpolate
            return lower_bound + (bound - lower_bound) * (target - below) / (count - below)
        lower_bound, below = bound, count
    raise AssertionError("unreachable")


def test_the_outpost_in_buckets():
    cumulative = histogram(LATENCIES_MS)
    assert cumulative == [90, 90, 95, 95, 99, 99, 100, 100]
    per_bucket = [b - a for a, b in itertools.pairwise([0] + cumulative)]
    assert per_bucket == [90, 0, 5, 0, 4, 0, 1, 0]
    over_objective = cumulative[-1] - cumulative[BOUNDS_MS.index(200)]
    assert over_objective == 5                        # exact, because 200 is a bucket bound


def test_a_bucket_estimate_is_an_approximation():
    cumulative = histogram(LATENCIES_MS)
    assert estimate(cumulative, 0.95) == pytest.approx(100.0)    # exact answer: 101
    assert estimate(cumulative, 0.99) == pytest.approx(500.0)    # exact answer: 525
    assert percentile(LATENCIES_MS, 0.99) == pytest.approx(525.0)


def test_histograms_merge_by_adding_counts():
    worker_a, worker_b = LATENCIES_MS[:60], LATENCIES_MS[60:]
    merged = [a + b for a, b in zip(histogram(worker_a), histogram(worker_b))]
    assert merged == histogram(LATENCIES_MS)     # unlike percentiles, counts add up`,
      explanation:
        "With a bucket boundary at 200 ms, the five requests over the objective are counted exactly. The p95 estimate from buckets is 100 ms, against an exact 101, and p99 is 500 against 525: close enough to alert on, not to argue over. Splitting the data between two workers and adding their bucket counts gives exactly the histogram of all the data.",
    },
    {
      type: "text",
      content:
        "6. Time every outcome. The slowest requests are often the ones that fail or are cancelled, so a timer that records only successes hides exactly the requests the users complained about. Use time.perf_counter(), a monotonic clock, measure in a finally block, label each measurement with how the call ended, and never let a failure to record break the request. Timing Every Outcome, in Tools of the Trade, covers the full decorator: timeouts, business failures, cancellation and a bounded recorder.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import contextlib

import pytest


class FakeClock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now


@contextlib.contextmanager
def timed(route, record, clock):
    """Time the block and label how it ended. The recorder can never break the request."""
    start, outcome = clock(), "error"
    try:
        yield
        outcome = "ok"
    except asyncio.CancelledError:
        outcome = "cancelled"
        raise
    finally:
        with contextlib.suppress(Exception):
            record(route, outcome, clock() - start)


def test_every_outcome_is_timed():
    clock, recorded = FakeClock(), []
    with timed("/orders", lambda *r: recorded.append(r), clock):
        clock.now += 0.040
    with pytest.raises(ConnectionError), timed("/orders", lambda *r: recorded.append(r), clock):
        clock.now += 2.0
        raise ConnectionError("upstream reset")
    assert recorded == [("/orders", "ok", pytest.approx(0.040)), ("/orders", "error", pytest.approx(2.0))]`,
      explanation:
        "The clock and the recorder are passed in, so the test controls time and owns its records. A success and a failure are both recorded, with their durations, and the failure still reaches the caller.",
    },
    {
      type: "text",
      content:
        "7. Evidence before hypotheses. Back to the forty tickets. The evidence: 5% of requests over the objective in the last 100; an open-loop replay that shows a backlog after a two-second stall; an error budget burning at 20x in both windows (The Burning Ledger); and a trace of one slow order that ends at the queue (Follow the Freight). Each is an observation. 'The database stalled' is a hypothesis until something shows it. Keep latency and availability apart while you investigate: a slow answer and a failed one have different causes and different SLIs. And treat missing telemetry as a possible finding: a request the load balancer timed out may never appear in the application's numbers at all.",
    },
    {
      type: "text",
      content:
        "15-MINUTE LAB: The Green Dashboard Incident, a graded challenge in the Proving Grounds. Implement four functions, all in milliseconds. summarize(latencies_ms, threshold_ms=200) returns count, mean, p50, p95, p99, max and over_threshold_pct (the percentage strictly over the threshold) with the inclusive convention from section 2. It accepts any sequence, does not modify it, raises ValueError for an empty input or a negative value, and treats a single value as every percentile. open_loop_latencies(service_times_ms, interval_ms) applies section 4's assumptions: one worker, first come first served, request i due at i × interval_ms, nothing dropped, and an empty input gives an empty list. burn_rate(total, failures, slo=0.999) is the failure rate divided by (1 - slo), and 0.0 with no requests. should_page(short_window, long_window, slo=0.999, threshold=14.4) takes (total, failures) pairs and pages only if both burn rates are at least the threshold. Public tests cover the brief's dataset, edge cases, percentile boundaries, the two-second stall and the windows; a hidden test compares randomized data with a reference model. The boundary tests use values that are exact in binary floating point; The Burning Ledger explains why that matters.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus (not graded, needs FastAPI): build middleware that records each request's duration and status class in a histogram with fixed buckets, including a 200 ms boundary, exposes it at /metrics, and is tested with both successful and failing requests.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Average latency is 70 ms and availability is 99.99%, but users report freezes. How do you investigate, and what would you change about monitoring? First pin down what the numbers measure: which requests, over which window, timed where. Then look at the distribution rather than the mean: p99 and the share of requests over the objective, from histograms aligned with the objective, merged by adding counts rather than averaging percentiles. Measure load tests open-loop, from when each request was due, so stalls show up as the backlog users felt. Alert on error-budget burn over a long and a short window instead of monthly availability, and follow a slow request end to end with traces that cross queues. Treat each as evidence, and keep hypotheses separate until something confirms them.",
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
  tags: ["observability", "latency", "slo", "tracing", "testing", "statistics"],
  published: true,
  version: 2,
});
