import { SimulationSchema } from "../../schemas/simulation";

export const gracefulDegradationSimulation = SimulationSchema.parse({
  id: "sim-graceful-degradation",
  title: "Forecast Outage: Two Callers, Two Policies",
  description:
    "The upstream provider times out. Watch a dashboard degrade gracefully while payment authorization fails closed.",
  category: "reliability",
  initialState: "provider=healthy; cache=forecast@06:00; ledger=healthy",
  learningObjective:
    "Choose degradation behavior based on the correctness requirements of each operation.",
  steps: [
    {
      id: "provider-timeout",
      title: "Forecast provider times out",
      description: "The dashboard requests a forecast; the provider does not answer.",
      systemState: "provider=timeout; cache=forecast@06:00",
      metrics: { providerErrors: 1, staleResponses: 0, rejectedPayments: 0 },
      explanation:
        "A timeout is a signal that fresh data is unavailable, not proof that the provider is gone for good.",
    },
    {
      id: "dashboard-degrades",
      title: "Dashboard serves stale forecast",
      description: "The cached forecast is returned with stale=true and its 06:00 timestamp.",
      systemState: "dashboard=forecast@06:00 (STALE)",
      metrics: { providerErrors: 1, staleResponses: 1, rejectedPayments: 0 },
      explanation:
        "Optional, informational data can degrade, provided the user can see it is outdated.",
    },
    {
      id: "ledger-timeout",
      title: "Ledger becomes unavailable",
      description: "A payment authorization needs the current balance; the ledger times out.",
      systemState: "ledger=timeout; balance=unknown",
      metrics: { providerErrors: 2, staleResponses: 1, rejectedPayments: 0 },
      explanation:
        "The balance may have changed since any cached copy. A stale balance could approve an overdraft.",
    },
    {
      id: "payment-fails-closed",
      title: "Payment fails closed",
      description: "Authorization is refused with a retryable error instead of being approved.",
      systemState: "payment=rejected (AuthorizationUnavailable)",
      metrics: { providerErrors: 2, staleResponses: 1, rejectedPayments: 1 },
      explanation:
        "The caller can retry later. A wrong approval cannot be undone as easily as a refusal.",
    },
    {
      id: "recovery",
      title: "Provider recovers",
      description: "The next forecast request succeeds and refreshes the cache.",
      systemState: "provider=healthy; cache=forecast@09:15; dashboard=fresh",
      metrics: { providerErrors: 2, staleResponses: 1, rejectedPayments: 1 },
      explanation:
        "Degradation is temporary: once fresh data returns, the stale flag disappears.",
    },
  ],
});
