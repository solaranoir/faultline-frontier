import { SimulationSchema } from "../../schemas/simulation";

/** The Burning Ledger: Error Budgets and Multi-Window Alerting (issue 326). */
export const errorBudgetsSimulation = SimulationSchema.parse({
  id: "sim-error-budgets",
  title: "The Ledger at Burn Rate",
  description:
    "Follow one afternoon through the Outpost's error budget: a sustained burn, a mild spike, a five-minute outage, recovery, and a night with almost no traffic.",
  category: "reliability",
  initialState:
    "The objective is 99.9% of eligible requests over a rolling 30 days: 4,320 bad requests allowed out of 4.32 million. The page policy is 2% of the budget in an hour (14.4x), checked over a 60-minute and a 5-minute window.",
  learningObjective:
    "See how burn rate, two windows and a written policy decide when to page, and where silence and sparse traffic fool the arithmetic.",
  steps: [
    {
      id: "sustained",
      title: "A sustained burn",
      description:
        "For an hour, 2% of requests fail: 20 of every 1,000 a minute.",
      systemState:
        "PAGE: the 5-minute and 60-minute windows both burn at 20x, above 14.4.",
      metrics: { short_burn_x: 20, long_burn_x: 20, threshold_x: 14.4, monthly_availability_pct: 99.997 },
      explanation:
        "Monthly availability barely moves, which is why the old tile stayed green. The burn rate says the budget is going twenty times too fast.",
    },
    {
      id: "mild-spike",
      title: "A mild five-minute spike",
      description:
        "After a quiet hour, 5% of requests fail for five minutes, then stop.",
      systemState:
        "QUIET: the short window burns at 50x, the hour at about 4x.",
      metrics: { short_burn_x: 50, long_burn_x: 4.2, threshold_x: 14.4 },
      explanation:
        "The long window says too little budget was spent to matter. The AND rule holds the page back.",
    },
    {
      id: "outage",
      title: "Five minutes of total outage",
      description:
        "Every request fails for five minutes.",
      systemState:
        "PAGE: the short window burns at 1,000x and the hour at 83x.",
      metrics: { short_burn_x: 1000, long_burn_x: 83.3, budget_spent_pct: 11.6 },
      explanation:
        "A severe spike crosses the threshold in the long window on its own. The two-window rule does not suppress every short spike, and should not.",
    },
    {
      id: "cleared",
      title: "The page clears",
      description:
        "Five clean minutes after the outage, the short window is back to 0x.",
      systemState:
        "CLEARED, NOT RESOLVED: the page condition is gone; the hour still shows 83x and the six-hour ticket policy is still burning.",
      metrics: { short_burn_x: 0, long_burn_x: 83.3, ticket_policy_burning: 1 },
      explanation:
        "The alert cleared because the errors stopped, or because traffic or telemetry did. The spent budget and the unfixed cause remain; close the incident on evidence.",
    },
    {
      id: "night",
      title: "Three in the morning",
      description:
        "Five requests a minute arrive. In one five-minute window, 1 of 25 fails. Later, the metrics exporter dies and no requests are counted at all.",
      systemState:
        "NO PAGE, THEN NO DATA: too few requests to page on; then silence, which a burn-rate alert reads as 0x.",
      metrics: { short_window_requests: 25, min_requests: 100, burn_from_one_failure_x: 40, requests_counted_after_exporter_dies: 0 },
      explanation:
        "One failure in 25 requests is a 40x burn but not evidence of much. A minimum request count stops the false page, and a separate no-data alert catches the silence.",
    },
  ],
});
