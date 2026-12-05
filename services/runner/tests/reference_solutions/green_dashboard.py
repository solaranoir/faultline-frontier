"""Reference solution for challenge-green-dashboard."""

import math


def percentile(ordered: list[float], q: float) -> float:
    rank = (len(ordered) - 1) * q
    low, high = math.floor(rank), math.ceil(rank)
    return ordered[low] + (ordered[high] - ordered[low]) * (rank - low)


def summarize(latencies_ms, threshold_ms: float = 200.0) -> dict:
    ordered = sorted(latencies_ms)
    if not ordered:
        raise ValueError("no latencies to summarize")
    if ordered[0] < 0:
        raise ValueError("latency cannot be negative")
    count = len(ordered)
    over = sum(1 for value in ordered if value > threshold_ms)
    return {
        "count": count,
        "mean": sum(ordered) / count,
        "p50": percentile(ordered, 0.50),
        "p95": percentile(ordered, 0.95),
        "p99": percentile(ordered, 0.99),
        "max": ordered[-1],
        "over_threshold_pct": 100 * over / count,
    }


def open_loop_latencies(service_times_ms, interval_ms: float) -> list[float]:
    latencies = []
    worker_free_at = 0.0
    for i, service in enumerate(service_times_ms):
        sent = i * interval_ms
        start = max(sent, worker_free_at)  # waits behind earlier requests
        worker_free_at = start + service
        latencies.append(worker_free_at - sent)
    return latencies


def burn_rate(total: int, failures: int, slo: float = 0.999) -> float:
    if total == 0:
        return 0.0
    return (failures / total) / (1 - slo)


def should_page(short_window, long_window, slo: float = 0.999, threshold: float = 14.4) -> bool:
    return all(burn_rate(*window, slo=slo) >= threshold for window in (short_window, long_window))
