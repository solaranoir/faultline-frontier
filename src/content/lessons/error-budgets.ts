import { LessonSchema } from "../../schemas/lesson";

/** Issue 326: the error-budget and alerting material from The Green Dashboard Incident, corrected and expanded. */
export const errorBudgetsLesson = LessonSchema.parse({
  id: "lesson-error-budgets",
  slug: "error-budgets",
  title: "The Burning Ledger: Error Budgets and Multi-Window Alerting",
  summary:
    "Monthly availability said 99.997% while users failed for an hour. Define what counts as a good and a bad request, turn an objective into an error budget, measure how fast it burns, derive the page threshold from a written policy, and alert on two windows without trusting silence or a single request at 3 a.m.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-error-budgets",
  estimatedMinutes: 30,
  learningObjectives: [
    "Define SLI, SLO, SLA, error budget and burn rate, and decide which requests are eligible and which are bad",
    "Compute a burn rate, and how long the remaining budget lasts at that rate, stating the assumptions",
    "Derive a page threshold such as 14.4 from a budget policy and its window",
    "Combine a long and a short window, and explain which spikes still page and why a cleared alert is not a resolved incident",
    "Handle missing telemetry, low traffic and alert severity explicitly, and test exact threshold boundaries",
  ],
  prerequisites: [
    "Fail Closed or Degrade Gracefully?",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Outpost's quartermaster keeps a ledger of the failures the month can afford. The objective is that 99.9% of requests succeed, so of the 4.32 million requests the Outpost serves in thirty days, 4,320 may fail. Last Tuesday 2% of requests failed for an hour, and nobody was paged: monthly availability read 99.997% and the tile stayed green. The ledger tells a different story. That hour spent almost 3% of the month's allowance, at a pace that would empty a full month's budget in a day and a half. This lesson builds the alert that reads the ledger.",
    },
    {
      type: "text",
      content:
        "1. Five terms before any code. A service level indicator (SLI) is a measured ratio: good events divided by eligible events, such as answered requests over all user requests. A service level objective (SLO) is a target for an SLI over a window: 99.9% of eligible requests succeed, over a rolling 30 days. A service level agreement (SLA) is a contract with consequences, such as refunds, and is usually looser than the SLO so the team has warning before it is breached. The error budget is what the objective allows to go wrong: 0.1% of eligible requests, 4,320 of the month's 4.32 million. The burn rate is how fast that budget is being spent compared with the pace that would use it exactly by the end of the window: at 1x the budget lasts the window, at 20x it lasts a twentieth of it.",
    },
    {
      type: "text",
      content:
        "2. Eligible and bad. An SLI is only as honest as its definition of eligible and bad, so write it down. Health checks and metric scrapers are not users, so they are not eligible. A 404 means the user asked for something that does not exist; the service did its job. A 503 is bad, and so is a 429 from our own rate limiter: the user was turned away. Availability is not the only SLI. A latency SLI counts answered requests slower than a threshold as bad, because to a user a ten-second answer and no answer feel much the same. The two SLIs have different eligible populations: a request that failed has no latency worth judging, so it counts against availability only.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass


@dataclass(frozen=True)
class Request:
    route: str
    status: int
    duration_ms: float


NOT_USER_TRAFFIC = {"/healthz", "/metrics"}  # probes and scrapers are not users


def availability_sli(requests) -> tuple[int, int]:
    """(eligible, bad): bad means the service failed the user."""
    eligible = [r for r in requests if r.route not in NOT_USER_TRAFFIC]
    bad = [r for r in eligible if r.status >= 500 or r.status == 429]
    return len(eligible), len(bad)


def latency_sli(requests, threshold_ms: float) -> tuple[int, int]:
    """(eligible, bad): only answered requests have a latency worth judging."""
    answered = [r for r in requests if r.route not in NOT_USER_TRAFFIC and r.status < 500]
    slow = [r for r in answered if r.duration_ms > threshold_ms]
    return len(answered), len(slow)


TRAFFIC = [
    Request("/orders", 200, 40),
    Request("/orders", 200, 200),   # exactly at the threshold: good
    Request("/orders", 200, 950),   # answered, but too slow
    Request("/orders", 404, 12),    # the user asked for something that isn't there
    Request("/orders", 503, 30),    # the service failed
    Request("/orders", 429, 2),     # we turned the user away
    Request("/healthz", 503, 1),    # a probe, not a user
]


def test_availability_counts_only_user_traffic_and_service_failures():
    assert availability_sli(TRAFFIC) == (6, 2)  # the 503 and the 429


def test_latency_judges_answered_requests_against_the_threshold():
    assert latency_sli(TRAFFIC, threshold_ms=200) == (5, 1)  # only the 950 ms request`,
      explanation:
        "Seven requests, two SLIs. Availability excludes the health check, ignores the 404, and counts the 503 and the 429: 2 bad of 6 eligible. Latency judges the five answered requests against 200 ms. A request of exactly 200 ms is good, because the objective says slower than 200 ms is bad; choose the comparison on purpose, and test the boundary.",
    },
    {
      type: "text",
      content:
        "3. Burn rate and the time that is left. The burn rate is the bad fraction divided by the budget fraction: 200 bad of 10,000 is 2%, against a 0.1% budget, so 20x. It is tempting to say that a month's budget lasts 30 / 20 = 1.5 days at that rate, and the earlier version of this material did. That holds only if two assumptions are true: the budget was untouched when the burn started, and traffic stays constant. If 60% of the month's budget is already spent, 20x empties the rest in 14.4 hours, not 36. In general, hours left = unspent fraction × the window's hours / burn rate. The window matters too. A rolling 30-day window always covers the last 30 days, so a bad day weighs on the budget for 30 days and then ages out. A calendar month resets on the first, so the same bad day on the 30th is forgotten two days later. Pick one and say which.",
    },
    {
      type: "code",
      language: "python",
      code: `import math

import pytest


def burn_rate(total: int, bad: int, slo: float) -> float:
    """Observed bad fraction divided by the allowed bad fraction (1 - slo)."""
    if not 0 < slo < 1:
        raise ValueError(f"an SLO must be between 0 and 1, got {slo}")
    if total < 0 or bad < 0 or bad > total:
        raise ValueError(f"impossible counts: {bad} bad of {total}")
    if total == 0:
        return 0.0  # no traffic burns nothing; whether that is good news is another question
    return (bad / total) / (1 - slo)


def hours_to_exhaustion(budget_left: float, burn: float, period_days: float = 30) -> float:
    """At a constant burn rate, how long until the unspent budget is gone.

    budget_left is the unspent fraction of the period's budget: 1.0 is untouched.
    """
    if burn <= 0:
        return math.inf
    return budget_left * period_days * 24 / burn


def test_two_percent_failing_against_a_99_9_objective_is_a_20x_burn():
    assert burn_rate(10_000, 200, slo=0.999) == pytest.approx(20.0)
    assert burn_rate(10_000, 10, slo=0.999) == pytest.approx(1.0)  # exactly on budget


def test_a_day_and_a_half_only_if_the_budget_was_untouched():
    assert hours_to_exhaustion(1.0, 20.0) == pytest.approx(36.0)   # a full 30-day budget
    assert hours_to_exhaustion(0.4, 20.0) == pytest.approx(14.4)   # 60% already spent this month
    assert hours_to_exhaustion(0.4, 0.0) == math.inf


def test_impossible_inputs_are_refused_not_guessed():
    for total, bad, slo in [(10, 11, 0.999), (-1, 0, 0.999), (10, 1, 1.0), (10, 1, 0.0)]:
        with pytest.raises(ValueError):
            burn_rate(total, bad, slo)
    assert burn_rate(0, 0, 0.999) == 0.0`,
      explanation:
        "burn_rate refuses inputs that cannot happen, such as more bad requests than requests or an objective of 100%, instead of returning a number for them. With no traffic it returns 0.0: nothing was burned. Whether silence is good news is a separate question, answered in section 7. hours_to_exhaustion makes the budget-left assumption explicit: the same 20x burn leaves 36 hours with a full budget and 14.4 with 40% of it left.",
    },
    {
      type: "text",
      content:
        "4. Where 14.4 comes from. Alert thresholds come from a policy about the budget, not from intuition. A common policy pages someone if 2% of the 30-day budget is spent within one hour. Spending 2% of a 720-hour budget in 1 hour means burning at 0.02 × 720 / 1 = 14.4 times the sustainable rate. The same arithmetic gives 6 for 5% of the budget in six hours (a page, or a ticket during working hours), and 1 for 10% in three days (a ticket). This lesson's policy pages at 14.4 over an hour and files a ticket at 6 over six hours. Change the period to 28 days and 14.4 becomes 13.44: the number belongs to the policy, so derive it rather than copying it.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest


def page_threshold(budget_fraction: float, window_hours: float, period_days: float = 30) -> float:
    """The burn rate at which budget_fraction of the period's budget goes in window_hours."""
    return budget_fraction * period_days * 24 / window_hours


def test_where_14_4_comes_from():
    assert page_threshold(0.02, window_hours=1) == pytest.approx(14.4)   # 2% of the month in an hour
    assert page_threshold(0.05, window_hours=6) == pytest.approx(6.0)    # 5% in six hours
    assert page_threshold(0.10, window_hours=72) == pytest.approx(1.0)   # 10% in three days


def test_the_threshold_depends_on_the_period():
    assert page_threshold(0.02, window_hours=1, period_days=28) == pytest.approx(13.44)`,
      explanation:
        "page_threshold is the whole derivation: budget fraction × period hours / window hours. Keeping it as a function means a policy change (a different period, a stricter budget fraction) changes the threshold with it, instead of leaving a magic number behind.",
    },
    {
      type: "text",
      content:
        "5. Two windows, and which spikes still page. An hour-long window alone is slow to start and slow to stop: after the errors end it keeps alerting for most of an hour. Add a short window, here five minutes, a twelfth of the long one, and page only when both burn at or above the threshold. The long window answers whether enough budget has been spent to matter; the short one answers whether it is still happening, and lets the alert clear within minutes of recovery. It is often said that the AND rule suppresses short spikes. It suppresses mild ones. A five-minute burst of 5% errors burns 50x in the short window but only about 4x over the hour, so it does not page. Five minutes of total outage burns 1,000x in the short window and 83x over the hour, which crosses 14.4 on its own, so it pages, as it should: those five minutes spent more than a tenth of the month's budget.",
    },
    {
      type: "code",
      language: "python",
      code: `import math

import pytest

SLO = 0.999
THRESHOLD = 14.4
LONG, SHORT = 60, 5  # minutes: an hour, and a twelfth of it


def window(per_minute, end: int, minutes: int) -> tuple[int, int]:
    """Sum (total, bad) over the \`minutes\` minutes ending at minute \`end\`."""
    recent = per_minute[max(0, end - minutes):end]
    return sum(t for t, _ in recent), sum(b for _, b in recent)


def burn(total: int, bad: int) -> float:
    return 0.0 if total == 0 else (bad / total) / (1 - SLO)


def at_least(value: float, threshold: float) -> bool:
    # 1 - 0.999 is not exactly 0.001 in binary, so an exact 14.4 can arrive as 14.399999999999...
    return value >= threshold or math.isclose(value, threshold, rel_tol=1e-9)


def should_page(per_minute, end: int) -> bool:
    return all(at_least(burn(*window(per_minute, end, w)), THRESHOLD) for w in (SHORT, LONG))


def minutes(count, total=1_000, bad=0):
    return [(total, bad)] * count


def test_a_sustained_two_percent_burn_pages():
    assert should_page(minutes(60, bad=20), end=60)  # 20x in both windows


def test_a_mild_five_minute_spike_does_not():
    traffic = minutes(55) + minutes(5, bad=50)   # 5% failing for five minutes
    assert burn(*window(traffic, 60, SHORT)) == pytest.approx(50.0)
    assert burn(*window(traffic, 60, LONG)) == pytest.approx(4.17, abs=0.01)
    assert not should_page(traffic, end=60)


def test_a_severe_five_minute_outage_pages_on_its_own():
    traffic = minutes(55) + minutes(5, bad=1_000)  # everything failing for five minutes
    assert burn(*window(traffic, 60, LONG)) == pytest.approx(83.3, abs=0.1)
    assert should_page(traffic, end=60)  # the AND rule does not suppress it


def test_the_alert_clears_when_the_short_window_does_not_when_the_incident_ends():
    traffic = minutes(55) + minutes(5, bad=1_000) + minutes(5)
    assert burn(*window(traffic, 65, LONG)) > THRESHOLD     # the hour still shows the damage
    assert not should_page(traffic, end=65)                 # but the page condition has cleared


def test_exactly_at_the_threshold_pages():
    exact = minutes(60, total=10_000, bad=144)  # 1.44% bad: a burn of exactly 14.4
    assert burn(*window(exact, 60, LONG)) < THRESHOLD             # ...as computed in floating point
    assert burn(*window(exact, 60, LONG)) == pytest.approx(THRESHOLD)
    assert should_page(exact, end=60)
    assert not should_page(minutes(60, total=10_000, bad=143), end=60)`,
      explanation:
        "Traffic is a list of per-minute (total, bad) counts, so every scenario is exact and nothing waits on a real clock. The last test is a lesson of its own: 144 bad in 10,000 is a burn of exactly 14.4 on paper, but 1 - 0.999 is not exactly 0.001 in binary floating point, so the computed burn is 14.399999999999. Comparing with plain >= would miss the page by a rounding error. at_least treats values equal up to floating-point error as reaching the threshold, and the boundary test proves it, along with 143 bad, which must not page.",
    },
    {
      type: "text",
      content:
        "6. A cleared alert is not a resolved incident. The page condition clears when the short window drops below the threshold. That happens when the errors stop, but also when the traffic stops, when the metrics pipeline stops, or when a rollback hides a fault that will return with the next deploy. The budget that was spent stays spent: after a five-minute outage, the hour still shows an 83x burn, and the six-hour ticket policy is still burning after the page has cleared. Close the incident on evidence (the cause found and fixed, the SLI back to normal on real traffic), not on the alert going quiet.",
    },
    {
      type: "text",
      content:
        "7. Silence, sparse traffic and severity. Zero requests burn zero budget, so a burn-rate alert stays silent through a total outage in which no request reaches the service, and through a broken metrics exporter. Alert on missing data separately. Low traffic has the opposite problem: at 3 a.m., one failure in five requests is a 200x burn. Require a minimum number of requests in each window before a rate counts, or use longer windows for low-traffic services. Watch what a request is, too: if one batch call carries a thousand orders, counting it as one request underweights its failure, so weight by what users experience. Finally, severity: a fast burn wakes someone up, a slow burn becomes a ticket for working hours, and both go to the team that owns the service.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

SLO = 0.999


def burn(total: int, bad: int) -> float:
    return 0.0 if total == 0 else (bad / total) / (1 - SLO)


def page_decision(short, long, threshold=14.4, min_requests=100) -> str:
    """'page', 'ok' or 'no-data'. Each window is (total, bad)."""
    if long[0] == 0:
        return "no-data"            # silence is not health: alert on missing telemetry separately
    if short[0] < min_requests or long[0] < min_requests:
        return "ok"                 # too few requests for a rate to mean anything
    burning = all(burn(*w) >= threshold for w in (short, long))
    return "page" if burning else "ok"


def test_no_traffic_is_reported_as_missing_data_not_as_health():
    assert page_decision((0, 0), (0, 0)) == "no-data"


def test_one_failure_in_five_requests_does_not_page_at_night():
    assert burn(5, 1) == pytest.approx(200.0)      # an alarming rate from one request
    assert page_decision((5, 1), (40, 1)) == "ok"


def test_enough_traffic_still_pages():
    assert page_decision((1_000, 20), (12_000, 200)) == "page"`,
      explanation:
        "page_decision has three answers, not two. No requests at all is no-data, which should raise its own alert. Too few requests in either window is ok for paging purposes, however alarming the rate. Only with enough traffic does the burn rate decide. The graded challenge adds the ticket policy on top.",
    },
    {
      type: "text",
      content:
        "8. Debrief. Decide what is eligible and what is bad, for availability and for latency, and write it down. Measure burn rate against the budget, and when you say how long the budget lasts, say what you assumed about what was already spent and about traffic. Derive thresholds from a policy (2% in an hour is 14.4 on a 30-day budget), page only when a long and a short window agree, test the exact boundary, and handle silence and sparse traffic on purpose. The Green Dashboard Incident uses these numbers to show why its status page stayed green.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Availability for the month is 99.97%, above the 99.9% objective. Why might you still page someone right now? Because the monthly number averages over thirty days, and the question that matters is how fast the remaining budget is being spent. If 2% of requests are failing now, the burn rate against a 0.1% budget is 20x: the rest of the budget is gone in hours. Page when both a long window (enough budget spent to matter) and a short window (still happening) burn faster than the threshold your policy derives, such as 14.4 for 2% of a 30-day budget in an hour, and alert separately when there is no data at all.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: An objective is a budget. Alert on how fast it is being spent, not on how much of the month it still looks like you have.",
    },
  ],
  simulationId: "sim-error-budgets",
  quizId: "quiz-error-budgets",
  tags: ["observability", "slo", "error-budgets", "alerting", "testing"],
  published: true,
  version: 1,
});
