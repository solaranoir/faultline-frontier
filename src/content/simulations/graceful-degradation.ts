import { SimulationSchema } from "../../schemas/simulation";

export const gracefulDegradationSimulation = SimulationSchema.parse({
  id: "sim-graceful-degradation",
  title: "Forecast Outage: Two Callers, Two Policies",
  description:
    "The upstream provider times out. Watch a dashboard degrade gracefully while payment authorization fails closed.",
  category: "reliability",
  initialState: "provider=healthy; cache=forecast@06:00 UTC; ledger=healthy",
  learningObjective:
    "Choose degradation behavior based on the correctness requirements of each operation.",
  steps: [
    {
      id: "provider-timeout",
      title: "Forecast provider times out",
      description: "The dashboard requests a forecast; the provider does not answer.",
      systemState: "provider=timeout; cache=forecast@06:00 UTC",
      metrics: { dependencyErrors: 1, staleResponses: 0, rejectedPayments: 0 },
      explanation:
        "A timeout is an outage: fresh data is unavailable for now, so the forecast may fall back. A rejected API key would not qualify; it is a bug to surface, not an outage to hide.",
    },
    {
      id: "dashboard-degrades",
      title: "Dashboard serves stale forecast",
      description: "The cached forecast is returned with stale=true and its original 06:00 UTC fetch time.",
      systemState: "dashboard=forecast@06:00 UTC (STALE, 3 h old)",
      metrics: { dependencyErrors: 1, staleResponses: 1, rejectedPayments: 0 },
      explanation:
        "The copy is 3 hours old, inside the dashboard's 6-hour maximum staleness, so it can be shown, labeled as stale and dated. Past that limit, the dashboard would report the forecast as unavailable instead.",
    },
    {
      id: "ledger-timeout",
      title: "Ledger becomes unavailable",
      description: "A payment authorization needs the current balance; the ledger times out.",
      systemState: "ledger=timeout; balance=unknown",
      metrics: { dependencyErrors: 2, staleResponses: 1, rejectedPayments: 0 },
      explanation:
        "The balance may have changed since any cached copy. A stale balance could approve an overdraft.",
    },
    {
      id: "payment-fails-closed",
      title: "Payment fails closed",
      description: "The ledger did not answer, so the outcome is unavailable, not denied: authorization is refused with a retryable error and the payment is never captured.",
      systemState: "payment=rejected (AuthorizationUnavailable)",
      metrics: { dependencyErrors: 2, staleResponses: 1, rejectedPayments: 1 },
      explanation:
        "The caller can retry later. A wrong approval cannot be undone as easily as a refusal, and reporting insufficient funds would tell the customer something nobody checked.",
    },
    {
      id: "recovery",
      title: "Provider recovers",
      description: "The next forecast request succeeds, and the 09:15 UTC forecast replaces the cached copy.",
      systemState: "provider=healthy; cache=forecast@09:15 UTC; dashboard=fresh",
      metrics: { dependencyErrors: 2, staleResponses: 1, rejectedPayments: 1 },
      explanation:
        "Degradation is temporary: once fresh data returns, the stale flag disappears.",
    },
  ],
});
