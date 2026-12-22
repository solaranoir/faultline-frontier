import { SimulationSchema } from "../../schemas/simulation";

/** Issue 338: the Two Clerks, One Ledger simulation's contract step, expanded. */
export const serviceContractsSimulation = SimulationSchema.parse({
  id: "sim-service-contracts",
  title: "The Provider Changed the Terms",
  description:
    "Follow the forecast desk through five provider changes: a rename its fixture test missed, an added field its strict reader rejected, a unit change no schema noticed, and the two checks that finally see changes before production.",
  category: "network",
  initialState:
    "The forecast desk reads timestamp, kp_index and speed from an outside solar data provider every five minutes. Its CI has one contract test, which validates a response recorded in September.",
  learningObjective:
    "See which kinds of contract verification detect which provider changes, and how reader policy decides whether a change is harmless or an outage.",
  steps: [
    {
      id: "fixture-green",
      title: "Incident: Green CI, red production",
      description:
        "The provider ships a release that renames kp_index to kp. CI stays green: the contract test validates the September recording, which still has kp_index. In production, every reading fails validation.",
      systemState:
        "CAUGHT LATE: runtime validation rejects every reading at the boundary; no bad data stored, but forecasts stop for 3 hours.",
      metrics: { ci_failures: 0, readings_rejected: 36, hours_without_forecasts: 3 },
      explanation:
        "A recorded fixture never changes on its own, so it cannot detect a future provider change. Runtime validation saw it, but only once users were affected.",
    },
    {
      id: "strict-reader",
      title: "Earlier incident: A harmless field causes an outage",
      description:
        "In August the provider added a source field. The desk's model used extra=\"forbid\", so every response was rejected even though nothing the desk reads had changed.",
      systemState: "FIXED: the model became a tolerant reader: unknown fields ignored, used fields validated strictly.",
      metrics: { fields_added: 1, fields_used_changed: 0, readings_rejected_before: 288 },
      explanation:
        "Be tolerant of additions and strict about what you use. A tolerant reader still rejects the rename, because the field it needs is missing.",
    },
    {
      id: "unit-change",
      title: "Incident: Same shape, different meaning",
      description:
        "The provider switches speed from km/s to m/s without renaming it. Every response validates, and the desk forecasts solar wind a thousand times too fast.",
      systemState:
        "FIXED: the desk names the unit in its model (speed_km_s), adds a plausible range check, and asks the provider to version unit changes.",
      metrics: { schema_failures: 0, wrong_forecasts: 120, speed_ratio: 1000 },
      explanation:
        "Semantic and unit changes keep the schema intact. Units belong in names and in the written contract, with a range check as a backstop.",
    },
    {
      id: "sandbox",
      title: "Repair: Verify against the sandbox",
      description:
        "A nightly CI job calls the provider's sandbox and validates real responses with the same model. The provider's next rename reaches the sandbox two days before production.",
      systemState: "CAUGHT EARLY: the nightly job fails 2 days before the release; the desk adapts in time.",
      metrics: { days_of_warning: 2, production_incidents: 0 },
      explanation:
        "Sandbox verification sees provider changes once they reach the sandbox, as long as the sandbox runs what production will.",
    },
    {
      id: "consumer-contract",
      title: "Repair: The provider runs the desk's expectations",
      description:
        "The desk publishes a consumer contract listing the fields it reads. The provider's CI verifies it on every build. A later change dropping kp_index fails the provider's own build.",
      systemState: "PREVENTED: the breaking change never ships; the provider adds a versioned endpoint instead.",
      metrics: { provider_builds_failed: 1, consumer_incidents: 0 },
      explanation:
        "Consumer-driven contracts are the only check here that stops the provider before release, without a shared end-to-end environment.",
    },
  ],
});
