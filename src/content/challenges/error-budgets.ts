import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Burning Ledger: Error Budgets and Multi-Window Alerting (issue 326). */
export const errorBudgetsChallenge = CodingChallengeSchema.parse({
  "id": "challenge-error-budgets",
  "title": "The Burning Ledger: An Alert Policy",
  "description": "Turn requests into an availability SLI, measure the error budget's burn rate, derive thresholds from a policy, and decide when to page, file a ticket, or report missing data.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "from dataclasses import dataclass\n\n\n@dataclass(frozen=True)\nclass Request:\n    route: str\n    status: int\n    duration_ms: float\n\n\nNOT_USER_TRAFFIC = frozenset({\"/healthz\", \"/metrics\"})\n\n# Alert policies for a 30-day, 99.9% objective. Windows are in minutes.\nPAGE = {\"short\": 5, \"long\": 60, \"threshold\": 14.4}  # 2% of the budget in an hour\nTICKET = {\"short\": 30, \"long\": 360, \"threshold\": 6.0}  # 5% of the budget in six hours\nMIN_REQUESTS = 100  # a window with fewer requests than this never counts as burning\n\n\ndef availability_counts(requests) -> tuple[int, int]:\n    \"\"\"Return (eligible, bad) for an availability SLI.\n\n    Requests to NOT_USER_TRAFFIC routes are not eligible. An eligible request\n    is bad if its status is 500 or higher, or exactly 429.\n    \"\"\"\n    pass\n\n\ndef burn_rate(total: int, bad: int, slo: float = 0.999) -> float:\n    \"\"\"Observed bad fraction divided by the allowed bad fraction (1 - slo).\n\n    Return 0.0 when total is 0. Raise ValueError if slo is not strictly between\n    0 and 1, if a count is negative, or if bad is greater than total.\n    \"\"\"\n    pass\n\n\ndef page_threshold(budget_fraction: float, window_hours: float, period_days: float = 30) -> float:\n    \"\"\"The burn rate at which budget_fraction of the period's error budget is\n    spent in window_hours. 2% of a 30-day budget in one hour is 14.4.\"\"\"\n    pass\n\n\ndef evaluate(per_minute, end: int, slo: float = 0.999) -> str:\n    \"\"\"Decide what to do at minute `end`.\n\n    per_minute[i] is (total, bad) for minute i. A window of w minutes ending at\n    `end` covers minutes end - w to end - 1, cut off at minute 0.\n\n    Return, checking in this order:\n      \"no-data\" if the PAGE policy's long window has no requests at all;\n      \"page\"    if both PAGE windows burn at or above PAGE[\"threshold\"];\n      \"ticket\"  if both TICKET windows burn at or above TICKET[\"threshold\"];\n      \"ok\"      otherwise.\n    A window with fewer than MIN_REQUESTS requests is not burning. Treat a burn\n    rate that equals the threshold up to floating-point error as reaching it.\n    \"\"\"\n    pass\n",
  "instructions": "Implement four functions. availability_counts(requests) returns (eligible, bad): requests to the routes in NOT_USER_TRAFFIC are not eligible, and an eligible request is bad if its status is 500 or higher, or exactly 429. burn_rate(total, bad, slo=0.999) is the bad fraction divided by (1 - slo); it returns 0.0 when total is 0 and raises ValueError when slo is not strictly between 0 and 1, a count is negative, or bad exceeds total. page_threshold(budget_fraction, window_hours, period_days=30) is the burn rate that spends budget_fraction of the period's budget in window_hours. evaluate(per_minute, end, slo=0.999) decides at minute end, where per_minute[i] is (total, bad) and a window of w minutes covers minutes end - w to end - 1, cut off at 0. Return \"no-data\" if the PAGE policy's long window has no requests, \"page\" if both PAGE windows burn at or above its threshold, \"ticket\" if both TICKET windows do, and \"ok\" otherwise. A window with fewer than MIN_REQUESTS requests is not burning, and a burn rate equal to the threshold up to floating-point error reaches it. Do not change the provided constants or the Request class.",
  "expectedFunction": "evaluate",
  "hints": [
    "1 - 0.999 is not exactly 0.001 in binary: 144 bad in 10,000 computes to a burn of 14.399999999999. math.isclose helps at the boundary.",
    "Check the policies in the order given: a burn fast enough to page usually also satisfies the ticket policy.",
    "Slicing per_minute[max(0, end - w):end] gives the window; it is shorter than w near the start, and that is fine."
  ],
  "timeLimitSeconds": 5,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "availability",
      "name": "Availability counts",
      "description": "User traffic only; 5xx and 429 are bad, 404 is not; any iterable works.",
      "visibility": "public",
      "testId": "eb_availability_counts",
      "points": 10
    },
    {
      "id": "burn",
      "name": "Burn rate",
      "description": "20x for 2% against a 0.1% budget, 1x on budget, 0.0 with no traffic, other objectives.",
      "visibility": "public",
      "testId": "eb_burn_rate_values",
      "points": 10
    },
    {
      "id": "invalid",
      "name": "Impossible inputs",
      "description": "More bad than total, negative counts and objectives of 0 or 1 or more raise ValueError.",
      "visibility": "public",
      "testId": "eb_burn_rate_rejects_invalid",
      "points": 10
    },
    {
      "id": "threshold",
      "name": "Thresholds from policy",
      "description": "2% in an hour is 14.4, 5% in six hours is 6, 10% in three days is 1, and a 28-day period changes them.",
      "visibility": "public",
      "testId": "eb_page_threshold",
      "points": 10
    },
    {
      "id": "sustained",
      "name": "Sustained burns",
      "description": "20x pages, 7x for hours files a ticket, on-budget traffic is ok, and short histories still work.",
      "visibility": "public",
      "testId": "eb_sustained_burn_pages",
      "points": 15
    },
    {
      "id": "spikes",
      "name": "Spikes and recovery",
      "description": "A mild spike does not page, a five-minute outage does, and after it clears a ticket remains until the budget recovers.",
      "visibility": "public",
      "testId": "eb_spikes_and_recovery",
      "points": 15
    },
    {
      "id": "boundaries",
      "name": "Boundaries and sparse traffic",
      "description": "Exactly 14.4 pages, 143 in 10,000 does not, low traffic never pages, and no requests is no-data.",
      "visibility": "public",
      "testId": "eb_boundaries_and_low_traffic",
      "points": 15
    },
    {
      "id": "randomized",
      "name": "Randomized traffic",
      "description": "Sixty random per-minute series match an independent model built from prefix sums and exact fractions.",
      "visibility": "hidden",
      "testId": "eb_randomized",
      "points": 15
    }
  ],
  "tags": [
    "slo",
    "error-budgets",
    "alerting",
    "testing"
  ]
});
