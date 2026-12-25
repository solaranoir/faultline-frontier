import { SimulationSchema } from "../../schemas/simulation";

/** Find the Counterexample: Property-Based Testing (issue 337). */
export const findTheCounterexampleSimulation = SimulationSchema.parse({
  id: "sim-find-the-counterexample",
  title: "The Bucket That Passed",
  description:
    "Run the token bucket's original properties against a broken refill, watch a reference model catch it, and follow the failure as it shrinks.",
  category: "reliability",
  initialState:
    "A token bucket with capacity 3 and one token a second. Its tests generate sequences of takes and advances and check the original properties after each step.",
  learningObjective:
    "See why bounds-only properties pass broken code, how a reference model catches it, and what shrinking reports.",
  steps: [
    {
      id: "weak",
      title: "The old properties pass",
      description:
        "A refactor makes any advance refill the bucket to full. Generated sequences run against the original properties: tokens within bounds, time never removes tokens.",
      systemState:
        "GREEN: both properties hold for every sequence, and the bucket is wrong.",
      metrics: { failures: 0, capacity: 3, refill_per_s: 1 },
      explanation:
        "Refilling to full stays within bounds and never removes tokens. The properties say where the value may be, not how it should change.",
    },
    {
      id: "model",
      title: "Compare with a model",
      description:
        "The test now runs a whole-token reference model beside the bucket and compares the answer and the tokens after every operation.",
      systemState:
        "RED: after take, take, advance 1 s, the model has 2 tokens and the bucket has 3.",
      metrics: { model_tokens: 2, bucket_tokens: 3, failing_step: 3 },
      explanation:
        "A transition check says exactly how each operation must change the state, so a wrong refill can't hide.",
    },
    {
      id: "noisy",
      title: "The first failure is long",
      description:
        "With seed 1, the sixth generated sequence is the first to fail. It has 13 operations, with advances of 0 to 10 seconds.",
      systemState:
        "FAILING: 13 operations; the bug is somewhere in them.",
      metrics: { operations: 13, advances: 7, takes: 6 },
      explanation:
        "Generated failures are noisy. Reading one by hand would take longer than fixing the bug.",
    },
    {
      id: "shrink",
      title: "Shrinking",
      description:
        "The shrinker tries one-step-smaller sequences, removing an operation or shortening an advance, and keeps any that still fail.",
      systemState:
        "MINIMAL: take, take, advance 1 s. Nothing smaller fails.",
      metrics: { operations: 3, candidates_checked: 14, still_fails: 1 },
      explanation:
        "The minimal case names the bug: one second should add one token, and it added two.",
    },
    {
      id: "reproduce",
      title: "Reproduce it",
      description:
        "The run used seed 1. Running again with seed 1 finds the same failure and shrinks it to the same three operations.",
      systemState:
        "REPRODUCED: same seed, same counterexample.",
      metrics: { seed: 1, same_result: 1 },
      explanation:
        "A private random generator seeded per run makes every failure repeatable, in CI and on a laptop.",
    },
  ],
});
