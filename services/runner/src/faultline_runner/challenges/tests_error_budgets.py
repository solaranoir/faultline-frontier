"""Grading tests for challenge-error-budgets. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Traffic is a list of per-minute (total, bad) counts, so every scenario is exact
and nothing waits on a clock.
"""

import random
from fractions import Fraction

import pytest
from solution import Request, availability_counts, burn_rate, evaluate, page_threshold


def minutes(count, total=1_000, bad=0):
    return [(total, bad)] * count


def test_eb_availability_counts():
    traffic = [
        Request("/orders", 200, 40),
        Request("/orders", 404, 12),
        Request("/orders", 503, 30),
        Request("/orders", 429, 2),
        Request("/orders", 500, 9),
        Request("/healthz", 503, 1),
        Request("/metrics", 200, 1),
    ]
    assert availability_counts(traffic) == (5, 3), (
        "user traffic only; 5xx and 429 are bad, 404 is not"
    )
    assert availability_counts([]) == (0, 0)
    assert availability_counts(iter(traffic)) == (5, 3), "any iterable of requests"


def test_eb_burn_rate_values():
    assert burn_rate(10_000, 200) == pytest.approx(20.0), "2% failing against a 0.1% budget"
    assert burn_rate(10_000, 10) == pytest.approx(1.0), "exactly on budget"
    assert burn_rate(1_000, 10, slo=0.99) == pytest.approx(1.0)
    assert burn_rate(0, 0) == 0.0, "no traffic burns nothing"
    assert burn_rate(50, 50, slo=0.5) == pytest.approx(2.0)


def test_eb_burn_rate_rejects_invalid():
    for total, bad, slo in [
        (10, 11, 0.999),
        (-1, 0, 0.999),
        (10, -1, 0.999),
        (10, 1, 1.0),
        (10, 1, 0.0),
        (10, 1, 1.5),
    ]:
        with pytest.raises(ValueError):
            burn_rate(total, bad, slo)


def test_eb_page_threshold():
    assert page_threshold(0.02, 1) == pytest.approx(14.4)
    assert page_threshold(0.05, 6) == pytest.approx(6.0)
    assert page_threshold(0.10, 72) == pytest.approx(1.0)
    assert page_threshold(0.02, 1, period_days=28) == pytest.approx(13.44)


def test_eb_sustained_burn_pages():
    assert evaluate(minutes(60, bad=20), 60) == "page", "20x in both windows"
    assert evaluate(minutes(400, bad=7), 400) == "ticket", "7x for hours: a ticket, not a page"
    assert evaluate(minutes(400, bad=1), 400) == "ok", "on budget"
    assert evaluate(minutes(30, bad=20), 30) == "page", (
        "a window shorter than its history uses what there is"
    )


def test_eb_spikes_and_recovery():
    mild = minutes(55) + minutes(5, bad=50)
    assert evaluate(mild, 60) == "ok", "5% for five minutes: 50x now, about 4x over the hour"
    outage = minutes(55) + minutes(5, bad=1_000)
    assert evaluate(outage, 60) == "page", "a total outage pages even though it lasted five minutes"
    after = outage + minutes(5)
    assert evaluate(after, 65) == "ticket", (
        "the page has cleared, but the budget it spent still needs a ticket"
    )
    assert evaluate(after + minutes(360), 425) == "ok", (
        "six clean hours later, both policies are quiet"
    )


def test_eb_boundaries_and_low_traffic():
    assert evaluate(minutes(60, total=10_000, bad=144), 60) == "page", (
        "a burn of exactly 14.4 pages"
    )
    assert evaluate(minutes(60, total=10_000, bad=143), 60) != "page"
    assert evaluate(minutes(60, total=5, bad=1), 60) == "ticket", (
        "too few requests to page on, enough for a ticket"
    )
    assert evaluate(minutes(60, total=1, bad=1), 60) == "ok", (
        "60 requests an hour: too few for either policy"
    )
    assert evaluate(minutes(60, total=0), 60) == "no-data", "silence is not health"
    assert evaluate([], 0) == "no-data"
    assert evaluate(minutes(60, bad=20) + minutes(60, total=0), 120) == "no-data"


def burning(per_minute, end, short, long, threshold, slo):
    """Independent model: prefix sums and exact fractions, no floating point."""
    prefix_total, prefix_bad = [0], [0]
    for total, bad in per_minute:
        prefix_total.append(prefix_total[-1] + total)
        prefix_bad.append(prefix_bad[-1] + bad)
    budget = 1 - Fraction(str(slo))
    for w in (short, long):
        start = max(0, end - w)
        total = prefix_total[end] - prefix_total[start]
        bad = prefix_bad[end] - prefix_bad[start]
        if total < 100 or Fraction(bad, total) / budget < Fraction(str(threshold)):
            return False
    return True


def test_eb_randomized():
    for seed in range(60):
        rng = random.Random(3700 + seed)  # noqa: S311 (test data)
        length = rng.randint(1, 420)
        per_minute = []
        for _ in range(length):
            total = rng.choice([0, 3, 40, 200, 1_000])
            per_minute.append((total, rng.choice([0, 0, total // 100, total // 20, total])))
        end = rng.randint(0, length)
        recent = per_minute[max(0, end - 60) : end]
        if sum(t for t, _ in recent) == 0:
            expected = "no-data"
        elif burning(per_minute, end, 5, 60, 14.4, 0.999):
            expected = "page"
        elif burning(per_minute, end, 30, 360, 6.0, 0.999):
            expected = "ticket"
        else:
            expected = "ok"
        assert evaluate(per_minute, end) == expected, f"seed {seed}"
