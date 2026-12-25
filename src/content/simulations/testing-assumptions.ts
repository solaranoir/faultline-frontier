import { SimulationSchema } from "../../schemas/simulation";

/** Daily Engineering Brief, Edition 10 (October 25, 2026). Issue #19; refactored in issue 343. */
export const testingAssumptionsSimulation = SimulationSchema.parse({
  id: "sim-testing-assumptions-01",
  title: "Everything Passed, Nothing Was Tested",
  description:
    "A token-bucket suite has six tests and all of them pass. Run it against defective buckets and watch which assumptions it never checked.",
  category: "reliability",
  initialState:
    "TokenBucket(capacity=10, refill_per_second=2) on a fake clock, and a six-test suite whose bodies are ....",
  learningObjective:
    "See why empty tests are worse than failing ones, and how boundary checks and deliberate mutants make a suite trustworthy.",
  steps: [
    {
      id: "placeholders",
      title: "Six green tests",
      description:
        "The suite's test bodies are ..., and it runs against the correct bucket and a bucket with no cap.",
      systemState:
        "Every test passes on both. The suite can't tell a correct bucket from a broken one.",
      metrics: { tests: 6, passed_correct: 6, passed_broken: 6 },
      explanation:
        "An empty test passes everything. Unfinished checks should fail until they are written.",
    },
    {
      id: "boundary",
      title: "The last token",
      description:
        "A check asserts that ten immediate requests are accepted. A mutant uses > 1 instead of >= 1.",
      systemState:
        "The mutant refuses the tenth request, which needed exactly the last token. The check kills it.",
      metrics: { accepted_correct: 10, accepted_mutant: 9 },
      explanation:
        "Exact boundaries live where a value lands exactly on the limit.",
    },
    {
      id: "fraction",
      title: "Half a token, twice",
      description:
        "The clock advances 0.25 s twice on an empty bucket. A mutant counts whole seconds only.",
      systemState:
        "The correct bucket accepts after the second step; the mutant never does.",
      metrics: { tokens_after_two_steps: 1, mutant_tokens: 0 },
      explanation:
        "Fractions must accumulate; a fake clock makes that testable without sleeping.",
    },
    {
      id: "regression",
      title: "The clock goes back, then forward",
      description:
        "The clock reads 10, then 5, then 10 again. A mutant records the latest reading as last.",
      systemState:
        "The correct bucket adds nothing at the second 10. The mutant adds 10 tokens it never earned.",
      metrics: { correct_tokens_added: 0, mutant_tokens_added: 10 },
      explanation:
        "Only time beyond the latest reading counts. A test that never moves the clock backwards never checks it.",
    },
    {
      id: "verdict",
      title: "Against ten mutants",
      description:
        "The finished eleven-check suite runs on two correct buckets and ten defective ones.",
      systemState:
        "Both correct buckets pass every check; every defective bucket fails at least one.",
      metrics: { checks: 11, correct_failures: 0, mutants: 10, mutants_killed: 10 },
      explanation:
        "A suite is trustworthy when it passes what is right and fails what is wrong, and you have shown both.",
    },
  ],
});
