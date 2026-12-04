"""Grading tests for challenge-green-dashboard. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import random
import statistics

import pytest
from solution import burn_rate, open_loop_latencies, should_page, summarize

BRIEF = [20] * 90 + [80] * 5 + [500] * 4 + [3000]
KEYS = {"count", "mean", "p50", "p95", "p99", "max", "over_threshold_pct"}


def model_percentiles(values):
    if len(values) == 1:
        return values[0], values[0], values[0]
    cuts = statistics.quantiles(values, n=100, method="inclusive")
    return cuts[49], cuts[94], cuts[98]


def test_green_dashboard_brief_dataset():
    report = summarize(BRIEF)
    assert set(report) == KEYS, f"keys: {sorted(report)}"
    assert report["count"] == 100
    assert report["mean"] == pytest.approx(72.0), "7,200 ms over 100 requests"
    assert report["p50"] == pytest.approx(20.0)
    assert report["p95"] == pytest.approx(101.0), "rank 94.05: 80 + 0.05 * (500 - 80)"
    assert report["p99"] == pytest.approx(525.0), "rank 98.01: 500 + 0.01 * (3000 - 500)"
    assert report["max"] == 3000
    assert report["over_threshold_pct"] == pytest.approx(5.0)


def test_green_dashboard_edge_cases():
    with pytest.raises(ValueError):
        summarize([])
    with pytest.raises(ValueError):
        summarize([10, -1, 30])
    single = summarize([42])
    assert single["count"] == 1
    assert single["mean"] == single["p50"] == single["p95"] == single["p99"] == 42
    assert single["max"] == 42
    fast = summarize([15, 12, 18, 11])
    assert fast["over_threshold_pct"] == 0
    assert summarize([200, 201, 199, 200])["over_threshold_pct"] == pytest.approx(25.0), (
        "exactly 200 ms is not over a 200 ms threshold"
    )
    assert summarize([50, 300], threshold_ms=100)["over_threshold_pct"] == pytest.approx(50.0)
    data = [30, 10, 20]
    summarize(data)
    assert data == [30, 10, 20], "do not sort the caller's list in place"
    assert summarize((5, 1, 3))["p50"] == pytest.approx(3.0), "any sequence works"


def test_green_dashboard_percentile_boundaries():
    assert summarize([10, 20])["p95"] == pytest.approx(19.5)
    assert summarize([10, 20])["p50"] == pytest.approx(15.0)
    hundred = summarize(list(range(1, 101)))
    assert hundred["p95"] == pytest.approx(95.05)
    assert hundred["p99"] == pytest.approx(99.01)
    assert summarize([7] * 50)["p99"] == pytest.approx(7.0)
    for seed in range(5):
        rng = random.Random(seed)  # noqa: S311 (test data)
        values = [rng.uniform(1, 400) for _ in range(rng.randint(2, 60))]
        report = summarize(values)
        p50, p95, p99 = model_percentiles(values)
        assert report["p50"] == pytest.approx(p50), f"seed {seed}"
        assert report["p95"] == pytest.approx(p95), f"seed {seed}"
        assert report["p99"] == pytest.approx(p99), f"seed {seed}"


def test_green_dashboard_open_loop():
    assert open_loop_latencies([5, 5, 5], 10) == pytest.approx([5, 5, 5]), "no queueing"
    # A 100 ms stall at request 1: requests 2 and 3 were sent at 20 and 30 ms but wait.
    assert open_loop_latencies([5, 100, 5, 5], 10) == pytest.approx([5, 100, 95, 90])
    assert open_loop_latencies([], 10) == []

    # The brief's test: 10 ms service, one request every 20 ms, one 2-second pause.
    service = [10.0] * 300
    service[100] = 2000.0
    closed = service  # a closed-loop client only measures service time
    opened = open_loop_latencies(service, 20)
    assert summarize(closed)["p99"] < 100, "the closed loop hides the stall"
    assert summarize(opened)["p99"] > 1500, "the open loop shows the backlog"
    # request 100 + k waits 2000 - 10k ms: the backlog drains 10 ms per request
    assert opened[101] == pytest.approx(1990.0)
    assert sum(1 for x in opened if x > 200) == 180, "the stall plus 179 queued behind it"


def test_green_dashboard_burn_rate():
    assert burn_rate(10_000, 200) == pytest.approx(20.0), "2% failures against a 0.1% budget"
    assert burn_rate(10_000, 10) == pytest.approx(1.0), "exactly on budget"
    assert burn_rate(0, 0) == 0.0
    assert burn_rate(1_000, 10, slo=0.99) == pytest.approx(1.0)
    assert should_page((1_000, 20), (12_000, 200)) is True, "20x now and 16.7x over the hour"
    assert should_page((1_000, 20), (12_000, 30)) is False, "a short spike alone does not page"
    assert should_page((1_000, 1), (12_000, 200)) is False, "already recovered: do not page"
    # exactly at the threshold pages: 2 of 4 failed against a 75% SLO is a burn of exactly 2.0
    assert should_page((4, 2), (8, 4), slo=0.75, threshold=2.0) is True, "at the threshold pages"
    assert should_page((4, 2), (8, 3), slo=0.75, threshold=2.0) is False
    assert should_page((0, 0), (10_000, 500)) is False


def test_green_dashboard_randomized():
    for seed in range(40):
        rng = random.Random(1000 + seed)  # noqa: S311 (test data)
        size = rng.randint(1, 300)
        values = [
            rng.choice([rng.uniform(5, 60), rng.uniform(150, 260), 3000.0]) for _ in range(size)
        ]
        threshold = rng.choice([100.0, 200.0, 250.0])
        report = summarize(values, threshold_ms=threshold)
        p50, p95, p99 = model_percentiles(values)
        assert report["count"] == size
        assert report["mean"] == pytest.approx(statistics.fmean(values)), f"seed {seed}"
        assert (report["p50"], report["p95"], report["p99"]) == pytest.approx((p50, p95, p99))
        assert report["max"] == max(values)
        over = 100 * sum(v > threshold for v in values) / size
        assert report["over_threshold_pct"] == pytest.approx(over), f"seed {seed}"

        service = [rng.choice([5.0, 5.0, 5.0, 400.0]) for _ in range(rng.randint(0, 80))]
        interval = rng.choice([4.0, 10.0, 50.0])
        expected, free_at = [], 0.0
        for i, s in enumerate(service):
            free_at = max(i * interval, free_at) + s
            expected.append(free_at - i * interval)
        assert open_loop_latencies(service, interval) == pytest.approx(expected), f"seed {seed}"

    big = summarize([float(i % 1000) for i in range(200_000)])
    assert big["p99"] == pytest.approx(990.0, abs=1.0), "200,000 values in well under a second"
