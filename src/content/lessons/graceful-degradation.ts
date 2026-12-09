import { LessonSchema } from "../../schemas/lesson";

export const gracefulDegradationLesson = LessonSchema.parse({
  id: "lesson-graceful-degradation",
  slug: "graceful-degradation",
  title: "Fail Closed or Degrade Gracefully?",
  summary:
    "Decide when a stale fallback keeps the town running and when it quietly corrupts the ledger.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 30,
  learningObjectives: [
    "Distinguish optional data from correctness-critical decisions",
    "Serve a cached fallback that is clearly labeled as stale",
    "Explain why authorization and balance checks should fail closed",
    "Test both the degraded path and the fail-closed path",
  ],
  content: [
    {
      type: "text",
      content:
        "When a dependency fails, every caller must choose: return something useful but possibly outdated, or refuse the request. Graceful degradation means the operation still answers, at a lower quality it states openly: older data, fewer details, a visible label. Failing closed means the operation refuses rather than act on information it cannot verify, and the refusal is safe to retry. Neither is universally right. The correct choice depends on what goes wrong if the answer is stale.",
    },
    {
      type: "text",
      content:
        "Frontier scenario: the forecast API is down. A radio dashboard and a payment authorization endpoint both depend on upstream data. The dashboard can show this morning's forecast with a warning. The payment endpoint cannot approve a charge against a balance it cannot verify. The same outage reaches both, and they need opposite answers.",
    },
    {
      type: "text",
      content:
        "1. Policy belongs to the operation, not the dependency. It is tempting to decide once per dependency: \"the ledger is critical, the forecast API is not.\" But the same data can be fine for one use and dangerous for another. A balance cached at 09:02 is acceptable on the account page, labeled \"Balance as of 09:02; may not include recent activity.\" The same cached balance is unacceptable for approving a payment, because a charge made since 09:02 could turn that approval into an overdraft. Display tolerates stale data that is labeled; a decision that moves money, grants access or protects an invariant does not. Decide per operation, by asking what a wrong answer would cost.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "A generic 'fallback to cache on any error' wrapper is dangerous when applied blindly. Decide degradation per operation, not per HTTP client.",
    },
    {
      type: "text",
      content:
        "2. When cached data stops being usable. A fallback needs a limit. Every cached copy carries the time it was fetched, as a timezone-aware UTC timestamp, and that original time travels with it: a stale response reports when the data was fetched, never when it was served. The operation sets a maximum staleness, the oldest data it would still rather show than nothing. For the dashboard that is 6 hours; a forecast older than that has expired, and showing it would mislead more than it helps. An expired copy is treated exactly like no copy: the operation reports the forecast as unavailable instead of serving it. Advanced patterns such as serving stale data while one request refreshes it come later on the trail; the rule here is simply that stale has an upper bound.",
    },
    {
      type: "text",
      content:
        "3. Which failures may trigger the fallback. Fall back only when the dependency could not answer: a timeout, a refused connection, a server error (HTTP 5xx). Do not fall back on errors that mean your request or configuration is wrong, such as a rejected API key, an unknown region, or a response that fails validation. Serving old data there hides a bug that will not fix itself, and the dashboard would quietly age until the copy expired. Circuit Breaker Recovery adds one more eligible failure: when the breaker is open, the call is rejected in a millisecond instead of after a timeout, and the dashboard can serve its stale copy at once. The breaker decides whether to call the dependency; the degradation policy decides what to answer when the call cannot be made.",
    },
    {
      type: "text",
      content:
        "4. Fresh, stale or unavailable: say which. A degraded answer is only safe if the person reading it can tell. A fresh forecast shows when it was fetched. A stale one says the live forecast is unavailable and shows the original time and its age. When nothing usable is cached, the dashboard says the forecast is unavailable; it does not leave an empty chart or invent values.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass
from datetime import datetime, timedelta, timezone


class ProviderUnavailable(Exception):
    """The provider answered with a server error (HTTP 5xx)."""


class ForecastUnavailable(Exception):
    """No fresh forecast, and no cached one recent enough to show."""


# Failures that may trigger the fallback. A rejected API key or an unknown
# region is a bug to surface, not an outage to hide behind old data.
FALLBACK_ELIGIBLE = (TimeoutError, ConnectionError, ProviderUnavailable)

MAX_STALENESS = timedelta(hours=6)  # older than this, the dashboard shows nothing


@dataclass(frozen=True)
class CachedForecast:
    data: dict
    fetched_at: datetime            # when the provider answered, in UTC


@dataclass(frozen=True)
class ForecastResult:
    data: dict
    fetched_at: datetime            # always the original fetch time
    stale: bool


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def get_forecast(cache, provider, region: str, now=utc_now) -> ForecastResult:
    try:
        data = provider.fetch(region)
    except FALLBACK_ELIGIBLE as exc:
        cached = cache.load(region)             # a CachedForecast or None
        if cached is None:
            raise ForecastUnavailable(f"{region}: nothing cached") from exc
        if now() - cached.fetched_at > MAX_STALENESS:
            raise ForecastUnavailable(f"{region}: cached copy expired") from exc
        return ForecastResult(cached.data, cached.fetched_at, stale=True)

    entry = CachedForecast(data, fetched_at=now())
    cache.store(region, entry)      # the same type load() returns
    return ForecastResult(entry.data, entry.fetched_at, stale=False)


def banner(result: ForecastResult, now=utc_now) -> str:
    stamp = result.fetched_at.strftime("%H:%M UTC")
    if not result.stale:
        return f"Updated {stamp}"
    hours = (now() - result.fetched_at) / timedelta(hours=1)
    return (f"Live forecast unavailable. "
            f"Showing the {stamp} forecast ({hours:.0f} h old).")`,
      explanation:
        "The cache stores and returns the same type, CachedForecast, so the data and its fetch time are stored together and come back together. Only FALLBACK_ELIGIBLE failures reach the cache; a PermissionError for a rejected key propagates unchanged. The fallback refuses a copy older than MAX_STALENESS and raises ForecastUnavailable, chained to the original error so logs keep the cause. Times come from an injected clock that returns UTC, and a stale result keeps the original fetched_at. cache.store() sits outside the try, so a failing cache write is never mistaken for a provider outage. banner() turns the result into the label the dashboard shows.",
    },
    {
      type: "text",
      content:
        "5. Fail closed: denied is not the same as unavailable. Authorization has three outcomes, not two. Approved: the ledger answered and the balance covers the amount. Denied: the ledger answered and it does not. That is a final, correct answer, and retrying will not change it. Unavailable: the ledger did not answer, so nobody knows. Unavailable must never become approved, and it should not be reported as denied either: telling a customer they lack funds when you simply could not check is wrong, and the caller cannot tell it should retry. Fail closed means the protected operation, here capturing the payment, does not run, and the caller gets a retryable error that says why.",
    },
    {
      type: "code",
      language: "python",
      code: `from enum import StrEnum


class Decision(StrEnum):
    APPROVED = "approved"
    DENIED = "denied"               # the ledger answered: not enough funds


class AuthorizationUnavailable(Exception):
    """The ledger could not answer. Retryable, and never an approval."""


def authorize(ledger, account_id: str, amount: int) -> Decision:
    try:
        balance = ledger.fetch_balance(account_id)
    except (TimeoutError, ConnectionError) as exc:
        raise AuthorizationUnavailable(account_id) from exc   # fail closed
    return Decision.APPROVED if balance >= amount else Decision.DENIED


def pay(ledger, gateway, account_id: str, amount: int) -> Decision:
    decision = authorize(ledger, account_id, amount)    # raises if unknown
    if decision is Decision.APPROVED:
        gateway.capture(account_id, amount)             # the protected operation
    return decision`,
      explanation:
        "authorize() returns APPROVED or DENIED only when the ledger answered. A timeout or refused connection becomes AuthorizationUnavailable, chained to the original error. pay() calls the gateway only after an approval, so on a denial or an unavailable ledger the capture never runs. Other exceptions are not caught and also stop the payment.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "This is a simplified failure-policy demonstration, not a production payment flow. A real one reserves funds in the ledger atomically instead of reading a balance and capturing later, sends idempotency keys so a retried capture cannot charge twice, and handles partial failures between authorization and capture. The point here is only the policy: an unknown balance never becomes an approval.",
    },
    {
      type: "text",
      content:
        "6. Testing both policies deterministically. Inject everything that varies: a fixed clock, a fake cache, a fake provider that returns data or raises a chosen error, a fake ledger, and a fake gateway that records captures. Then write the cases as a matrix. For the forecast: each eligible failure crossed with each cache state (3 hours old, exactly 6, just past 6, nothing cached) gives eight cases, each with one expected outcome. Add a row for an ineligible failure with a usable cache, which must still raise. For payments, assert what the caller sees and what the gateway saw: the unavailable case passes only if AuthorizationUnavailable is raised and the gateway recorded no capture.",
    },
    {
      type: "code",
      language: "python",
      code: `from datetime import datetime, timedelta, timezone

import pytest

from forecast import (CachedForecast, ForecastUnavailable, banner,
                      get_forecast)
from payments import AuthorizationUnavailable, Decision, pay

NOW = datetime(2026, 12, 9, 9, 0, tzinfo=timezone.utc)
clock = lambda: NOW                     # noqa: E731  fixed time for every test


class FakeCache:
    def __init__(self, entries=None):
        self.entries = dict(entries or {})

    def load(self, region):
        return self.entries.get(region)

    def store(self, region, entry):
        self.entries[region] = entry


class FakeProvider:
    def __init__(self, data=None, error=None):
        self.data, self.error = data, error

    def fetch(self, region):
        if self.error:
            raise self.error
        return self.data


def cached(hours_old):
    return FakeCache({"mesa": CachedForecast({"snr": 12},
                                             NOW - timedelta(hours=hours_old))})


def test_fresh_forecast_is_cached_with_its_fetch_time():
    cache = FakeCache()
    result = get_forecast(cache, FakeProvider({"snr": 14}), "mesa", now=clock)
    assert (result.stale, result.fetched_at) == (False, NOW)
    assert cache.load("mesa") == CachedForecast({"snr": 14}, NOW)


@pytest.mark.parametrize("cache, outcome", [
    (cached(3), "stale"),                   # within the 6-hour limit
    (cached(6), "stale"),                   # exactly at the limit
    (cached(6.01), ForecastUnavailable),    # just past it: expired
    (FakeCache(), ForecastUnavailable),     # nothing cached
])
@pytest.mark.parametrize("failure", [
    TimeoutError("no answer"), ConnectionError("refused"),
])
def test_fallback_matrix(cache, outcome, failure):
    provider = FakeProvider(error=failure)
    if outcome is ForecastUnavailable:
        with pytest.raises(ForecastUnavailable):
            get_forecast(cache, provider, "mesa", now=clock)
        return
    result = get_forecast(cache, provider, "mesa", now=clock)
    assert result.stale
    assert result.fetched_at == cache.load("mesa").fetched_at   # original time


def test_ineligible_failure_is_not_hidden():
    provider = FakeProvider(error=PermissionError("API key rejected"))
    with pytest.raises(PermissionError):    # a usable cache exists, but no fallback
        get_forecast(cached(1), provider, "mesa", now=clock)


def test_banner_says_how_old_the_forecast_is():
    result = get_forecast(cached(3), FakeProvider(error=TimeoutError()), "mesa",
                          now=clock)
    assert banner(result, now=clock) == (
        "Live forecast unavailable. Showing the 06:00 UTC forecast (3 h old).")


class FakeLedger:
    def __init__(self, balance=None, error=None):
        self.balance, self.error = balance, error

    def fetch_balance(self, account_id):
        if self.error:
            raise self.error
        return self.balance


class FakeGateway:
    def __init__(self):
        self.captures = []

    def capture(self, account_id, amount):
        self.captures.append((account_id, amount))


def test_approved_payment_is_captured():
    gateway = FakeGateway()
    assert pay(FakeLedger(balance=500), gateway, "acct-7", 200) is Decision.APPROVED
    assert gateway.captures == [("acct-7", 200)]


def test_denied_payment_is_final_and_not_captured():
    gateway = FakeGateway()
    assert pay(FakeLedger(balance=100), gateway, "acct-7", 200) is Decision.DENIED
    assert gateway.captures == []


def test_unknown_balance_fails_closed_and_nothing_is_captured():
    gateway = FakeGateway()
    with pytest.raises(AuthorizationUnavailable):
        pay(FakeLedger(error=TimeoutError()), gateway, "acct-7", 200)
    assert gateway.captures == []           # the protected operation never ran`,
      explanation:
        "The two stacked parametrize decorators are the test matrix: four cache states times two eligible failures. The fixed clock makes the 6-hour boundary exact and lets the banner test check the precise label. test_fallback_matrix also checks that a stale result keeps the cached fetch time. For payments, gateway.captures is the observable proof: empty after a denial and after an unavailable ledger. Each test catches a specific regression: falling back on every error, removing the staleness limit, stamping stale data with the current time, storing raw data in the cache, approving or denying when the ledger is unknown, and capturing before refusing.",
    },
    {
      type: "text",
      content:
        "7. Make degradation visible to operators. A dashboard that silently serves stale data for a day looks perfectly healthy. Count degraded responses per operation and reason (timeout, circuit open, expired cache), log the age of every stale copy served, and alert when the share of stale responses or fail-closed refusals rises. Degradation is supposed to be temporary; the metrics are how you notice when it is not. The Green Dashboard Incident: Percentiles, Burn Rates, and Traces That Survive Queues covers measuring this in depth.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Degradation must preserve the correctness requirements of the operation. If a stale answer could move money, grant access, or violate an invariant, fail closed.",
    },
  ],
  simulationId: "sim-graceful-degradation",
  quizId: "quiz-graceful-degradation",
  tags: ["degradation", "caching", "fail-closed", "reliability"],
  published: true,
});
