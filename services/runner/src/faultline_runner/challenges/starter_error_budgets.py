from dataclasses import dataclass


@dataclass(frozen=True)
class Request:
    route: str
    status: int
    duration_ms: float


NOT_USER_TRAFFIC = frozenset({"/healthz", "/metrics"})

# Alert policies for a 30-day, 99.9% objective. Windows are in minutes.
PAGE = {"short": 5, "long": 60, "threshold": 14.4}  # 2% of the budget in an hour
TICKET = {"short": 30, "long": 360, "threshold": 6.0}  # 5% of the budget in six hours
MIN_REQUESTS = 100  # a window with fewer requests than this never counts as burning


def availability_counts(requests) -> tuple[int, int]:
    """Return (eligible, bad) for an availability SLI.

    Requests to NOT_USER_TRAFFIC routes are not eligible. An eligible request
    is bad if its status is 500 or higher, or exactly 429.
    """
    pass


def burn_rate(total: int, bad: int, slo: float = 0.999) -> float:
    """Observed bad fraction divided by the allowed bad fraction (1 - slo).

    Return 0.0 when total is 0. Raise ValueError if slo is not strictly between
    0 and 1, if a count is negative, or if bad is greater than total.
    """
    pass


def page_threshold(budget_fraction: float, window_hours: float, period_days: float = 30) -> float:
    """The burn rate at which budget_fraction of the period's error budget is
    spent in window_hours. 2% of a 30-day budget in one hour is 14.4."""
    pass


def evaluate(per_minute, end: int, slo: float = 0.999) -> str:
    """Decide what to do at minute `end`.

    per_minute[i] is (total, bad) for minute i. A window of w minutes ending at
    `end` covers minutes end - w to end - 1, cut off at minute 0.

    Return, checking in this order:
      "no-data" if the PAGE policy's long window has no requests at all;
      "page"    if both PAGE windows burn at or above PAGE["threshold"];
      "ticket"  if both TICKET windows burn at or above TICKET["threshold"];
      "ok"      otherwise.
    A window with fewer than MIN_REQUESTS requests is not burning. Treat a burn
    rate that equals the threshold up to floating-point error as reaching it.
    """
    pass
