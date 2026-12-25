import { SimulationSchema } from "../../schemas/simulation";

/** An Incomplete Signal: Partial Results and Completeness Contracts (issue 324). */
export const incompleteSignalSimulation = SimulationSchema.parse({
  id: "sim-incomplete-signal",
  title: "Three Sources, One Forecast",
  description:
    "Assemble a propagation forecast from solar, geomagnetic and model providers while one hangs, one isn't configured, one is stale, one has a bug and then none answer.",
  category: "reliability",
  initialState:
    "The forecast's contract expects three sources: solar, geomagnetic and propagation. Each call has a 50 ms timeout, the whole forecast a 1 s deadline, and readings must be under 60 s old.",
  learningObjective:
    "See why expected sources come from the contract, what each missing reason means, why bugs and cancellation aren't 'missing', and why an empty forecast is a policy decision.",
  steps: [
    {
      id: "partial",
      title: "The geomagnetic provider times out",
      description:
        "Solar and propagation answer at once; geomagnetic never does.",
      systemState:
        "DEGRADED: data has two sources, missing says geomagnetic: timeout, and complete is false.",
      metrics: { expected: 3, present: 2, missing_timeout: 1 },
      explanation:
        "Degraded results are only useful when consumers can recognize them.",
    },
    {
      id: "unconfigured",
      title: "A provider that isn't configured",
      description:
        "A deployment omits the geomagnetic provider entirely.",
      systemState:
        "With sources taken from the configuration, the response looks complete. With sources from the contract, it says geomagnetic: not-configured.",
      metrics: { configured: 2, expected: 3, missing_not_configured: 1 },
      explanation:
        "Expected sources must be defined independently of configured or responding providers.",
    },
    {
      id: "stale",
      title: "On time, but old",
      description:
        "The solar provider answers in 5 ms with a reading measured 61 s ago.",
      systemState:
        "solar: stale. The call succeeded; the data didn't meet the freshness limit.",
      metrics: { call_ms: 5, reading_age_s: 61, missing_stale: 1 },
      explanation:
        "Freshness is a limit on the data, separate from the timeout on the call.",
    },
    {
      id: "bug",
      title: "A KeyError in one provider",
      description:
        "The model provider raises KeyError on a renamed field.",
      systemState:
        "The forecast raises, and the other calls are cancelled. Nothing is reported as merely missing.",
      metrics: { exceptions_raised: 1, calls_cancelled: 2 },
      explanation:
        "A broad except would turn this bug into a permanent 'error' that looks like an outage.",
    },
    {
      id: "none",
      title: "Nobody answers",
      description:
        "All three providers fail or time out.",
      systemState:
        "The forecast raises NoSources instead of returning an empty 200.",
      metrics: { present: 0, raised: 1 },
      explanation:
        "What happens when every provider fails is a policy to choose on purpose, and to test.",
    },
  ],
});
