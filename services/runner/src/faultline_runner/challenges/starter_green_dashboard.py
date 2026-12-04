# Percentile convention for this challenge (the "inclusive" method, the same as
# statistics.quantiles(..., method="inclusive")): sort the values; for quantile q,
# rank = (n - 1) * q; interpolate linearly between the values at floor(rank) and
# ceil(rank). With one value, every percentile is that value.


def summarize(latencies_ms, threshold_ms: float = 200.0) -> dict:
    """Return {"count", "mean", "p50", "p95", "p99", "max", "over_threshold_pct"}.

    over_threshold_pct is the percentage of values strictly greater than
    threshold_ms (5 means 5%). Raise ValueError for an empty input or a negative
    value. Do not modify the input.
    """
    pass


def open_loop_latencies(service_times_ms, interval_ms: float) -> list[float]:
    """Latency of each request in an open-loop test against one worker.

    Request i is sent at i * interval_ms, whether or not earlier requests have
    finished. The worker handles one request at a time, in order, and request i
    takes service_times_ms[i] once it starts. Its latency is the time from when
    it was sent to when it finished, including any time spent waiting.
    """
    pass


def burn_rate(total: int, failures: int, slo: float = 0.999) -> float:
    """How fast the error budget is being spent: observed failure rate divided by
    the allowed failure rate (1 - slo). With no requests, return 0.0."""
    pass


def should_page(short_window, long_window, slo: float = 0.999, threshold: float = 14.4) -> bool:
    """Each window is (total, failures). Page only if the burn rate in BOTH windows
    is at least threshold: the short window shows it is happening now, the long
    window shows it is not a blip."""
    pass
