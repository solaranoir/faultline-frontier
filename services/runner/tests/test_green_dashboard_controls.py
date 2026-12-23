"""Negative controls and an independent model for challenge-green-dashboard (issue 326).

Grading is unchanged. These tests check the grader itself: each deliberately
flawed solution, derived from the reference by one edit, must be rejected by
the test that targets its flaw. The reference's open-loop latencies are also
checked against an event-by-event queue simulation that shares no code or
formula with the reference's recurrence.
"""

import heapq
import importlib.util
import random

import pytest
from test_harness import REFERENCES, run_harness

from faultline_runner.challenges import CHALLENGES
from faultline_runner.grading import grade

CHALLENGE = CHALLENGES["challenge-green-dashboard"]
REFERENCE = (REFERENCES / "green_dashboard.py").read_text()

# Each flaw: (name, text in the reference, replacement, the test that must fail).
FLAWS = [
    (
        "service_times_only",  # what a closed-loop client records
        "        latencies.append(worker_free_at - sent)\n",
        "        latencies.append(service)\n",
        "green_dashboard_open_loop",
    ),
    (
        "exclusive_percentiles",
        "    rank = (len(ordered) - 1) * q\n",
        "    rank = min(max((len(ordered) + 1) * q - 1, 0), len(ordered) - 1)\n",
        "green_dashboard_brief_dataset",
    ),
    (
        "nearest_rank",
        "    rank = (len(ordered) - 1) * q\n",
        "    rank = max(0, math.ceil(q * len(ordered)) - 1)\n",
        "green_dashboard_brief_dataset",
    ),
    (
        "threshold_inclusive",
        "    over = sum(1 for value in ordered if value > threshold_ms)\n",
        "    over = sum(1 for value in ordered if value >= threshold_ms)\n",
        "green_dashboard_edge_cases",
    ),
    (
        "sorts_input_in_place",
        "    ordered = sorted(latencies_ms)\n",
        "    latencies_ms.sort()\n    ordered = latencies_ms\n",
        "green_dashboard_edge_cases",
    ),
    (
        "accepts_negative",
        "    if ordered[0] < 0:\n",
        "    if False:\n",
        "green_dashboard_edge_cases",
    ),
    (
        "either_window_pages",
        "    return all(burn_rate(*window, slo=slo) >= threshold for window in (short_window, long_window))\n",  # noqa: E501
        "    return any(burn_rate(*window, slo=slo) >= threshold for window in (short_window, long_window))\n",  # noqa: E501
        "green_dashboard_burn_rate",
    ),
    (
        "threshold_strict",
        "    return all(burn_rate(*window, slo=slo) >= threshold for window in (short_window, long_window))\n",  # noqa: E501
        "    return all(burn_rate(*window, slo=slo) > threshold for window in (short_window, long_window))\n",  # noqa: E501
        "green_dashboard_burn_rate",
    ),
    (
        "no_traffic_divides",
        "    if total == 0:\n        return 0.0\n",
        "",
        "green_dashboard_burn_rate",
    ),
    (
        "budget_not_divided",
        "    return (failures / total) / (1 - slo)\n",
        "    return failures / total\n",
        "green_dashboard_burn_rate",
    ),
]


@pytest.mark.parametrize(("name", "old", "new", "catcher"), FLAWS, ids=[f[0] for f in FLAWS])
def test_each_flaw_is_rejected_by_its_test(tmp_path, name, old, new, catcher):
    assert REFERENCE.count(old) == 1, f"{name}: the reference changed; update this control"
    flawed = REFERENCE.replace(old, new)
    graded = grade(CHALLENGE, run_harness(tmp_path, CHALLENGE, flawed))
    outcomes = {t.test_id: t.outcome for t in graded.tests}
    assert graded.verdict == "rejected", name
    assert outcomes[catcher] in {"failed", "error"}, f"{name} should fail {catcher}: {outcomes}"


def load_reference():
    spec = importlib.util.spec_from_file_location(
        "green_dashboard_reference", REFERENCES / "green_dashboard.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def simulate_queue(service_times_ms, interval_ms):
    """Event-driven model of one first-come-first-served worker: arrivals and completions."""
    events = [
        (i * interval_ms, 1, i) for i in range(len(service_times_ms))
    ]  # (time, kind, request)
    heapq.heapify(events)
    waiting, busy, arrived, finished = [], False, {}, {}
    while events:
        now, kind, request = heapq.heappop(events)
        if kind == 0:  # completion (sorts before an arrival at the same instant)
            finished[request] = now
            busy = False
        else:
            arrived[request] = now
            waiting.append(request)
        if not busy and waiting:
            nxt = waiting.pop(0)
            busy = True
            heapq.heappush(events, (now + service_times_ms[nxt], 0, nxt))
    return [finished[i] - arrived[i] for i in range(len(service_times_ms))]


def test_reference_open_loop_matches_an_event_simulation():
    reference = load_reference()
    for seed in range(200):
        rng = random.Random(32600 + seed)  # noqa: S311 (test data)
        service = [float(rng.choice([1, 5, 10, 40, 400])) for _ in range(rng.randint(0, 120))]
        interval = float(rng.choice([1, 5, 10, 20, 50]))
        assert reference.open_loop_latencies(service, interval) == pytest.approx(
            simulate_queue(service, interval)
        ), f"seed {seed}"


def test_reference_percentiles_satisfy_invariants():
    reference = load_reference()
    for seed in range(200):
        rng = random.Random(9000 + seed)  # noqa: S311 (test data)
        values = [rng.uniform(0, 3000) for _ in range(rng.randint(1, 80))]
        report = reference.summarize(values)
        assert (
            min(values)
            <= report["p50"]
            <= report["p95"]
            <= report["p99"]
            <= report["max"]
            == max(values)
        )
        shuffled = values[:]
        rng.shuffle(shuffled)
        assert reference.summarize(shuffled) == pytest.approx(report)
        assert 0 <= report["over_threshold_pct"] <= 100
