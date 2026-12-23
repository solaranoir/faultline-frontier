"""Reference solution for challenge-error-budgets."""

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class Request:
    route: str
    status: int
    duration_ms: float


NOT_USER_TRAFFIC = frozenset({"/healthz", "/metrics"})
PAGE = {"short": 5, "long": 60, "threshold": 14.4}
TICKET = {"short": 30, "long": 360, "threshold": 6.0}
MIN_REQUESTS = 100


def availability_counts(requests) -> tuple[int, int]:
    eligible = [r for r in requests if r.route not in NOT_USER_TRAFFIC]
    bad = sum(1 for r in eligible if r.status >= 500 or r.status == 429)
    return len(eligible), bad


def burn_rate(total: int, bad: int, slo: float = 0.999) -> float:
    if not 0 < slo < 1:
        raise ValueError(f"slo must be between 0 and 1, got {slo}")
    if total < 0 or bad < 0 or bad > total:
        raise ValueError(f"impossible counts: {bad} bad of {total}")
    if total == 0:
        return 0.0
    return (bad / total) / (1 - slo)


def page_threshold(budget_fraction: float, window_hours: float, period_days: float = 30) -> float:
    return budget_fraction * period_days * 24 / window_hours


def _window(per_minute, end: int, minutes: int) -> tuple[int, int]:
    recent = per_minute[max(0, end - minutes) : end]
    return sum(t for t, _ in recent), sum(b for _, b in recent)


def _burning(per_minute, end: int, policy: dict, slo: float) -> bool:
    for minutes in (policy["short"], policy["long"]):
        total, bad = _window(per_minute, end, minutes)
        if total < MIN_REQUESTS:
            return False
        rate = burn_rate(total, bad, slo)
        if not (
            rate >= policy["threshold"] or math.isclose(rate, policy["threshold"], rel_tol=1e-9)
        ):
            return False
    return True


def evaluate(per_minute, end: int, slo: float = 0.999) -> str:
    if _window(per_minute, end, PAGE["long"])[0] == 0:
        return "no-data"
    if _burning(per_minute, end, PAGE, slo):
        return "page"
    if _burning(per_minute, end, TICKET, slo):
        return "ticket"
    return "ok"
