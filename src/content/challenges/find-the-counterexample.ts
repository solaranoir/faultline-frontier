import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Find the Counterexample: Property-Based Testing (issue 337): seeded operation sequences, a reference model and a shrinker, in the standard library. */
export const findTheCounterexampleChallenge = CodingChallengeSchema.parse({
  "id": "challenge-find-the-counterexample",
  "title": "Find the Counterexample: Generate, Compare, Shrink",
  "description": "Build a small property-based tester: a reference model of a token bucket, seeded operation sequences, and a shrinker that reports the smallest failing case.",
  "difficulty": "advanced",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import random\n\nOp = tuple[str, int]  # (\"take\", 0) or (\"advance\", seconds), seconds an int from 0 to 10\n\n\ndef generate_ops(rng: random.Random, max_len: int) -> list[Op]:\n    \"\"\"Return between 0 and max_len operations, drawing every choice from rng\n    (never from the random module directly), so a seed reproduces a run.\"\"\"\n    pass\n\n\ndef model(capacity: int, rate: int, ops: list[Op]) -> list[tuple[bool | None, int]]:\n    \"\"\"The reference: a bucket that starts full with `capacity` whole tokens.\n    For each operation return (granted, tokens after): a take is granted and\n    spends one token if at least one is left; an advance of s seconds adds\n    s * rate tokens, up to capacity, and its granted value is None.\"\"\"\n    pass\n\n\ndef first_mismatch(make_bucket, capacity: int, rate: int, ops: list[Op]) -> int | None:\n    \"\"\"Build make_bucket(capacity, rate), apply ops in order, and return the\n    index of the first operation where its try_take() result (for a take) or\n    its .tokens afterwards differs from the model. None if it never differs.\"\"\"\n    pass\n\n\ndef shrink(ops: list[Op], still_fails) -> list[Op]:\n    \"\"\"Starting from a failing list, keep taking any smaller candidate that\n    still fails: one operation removed, or one advance's seconds lowered by 1.\n    Stop when no such candidate fails. Never call still_fails on a list that\n    is not one of these candidates. Return the result; don't change ops.\"\"\"\n    pass\n\n\ndef find_counterexample(make_bucket, capacity, rate, seed, runs=200, max_len=30):\n    \"\"\"Generate up to `runs` operation lists from random.Random(seed). Return the\n    first failing one, shrunk, or None if none fails.\"\"\"\n    pass\n",
  "instructions": "Implement generate_ops(rng, max_len): 0 to max_len operations, each (\"take\", 0) or (\"advance\", seconds) with seconds from 0 to 10, drawn only from rng. model(capacity, rate, ops) returns (granted, tokens after) per operation for a bucket that starts full: a take is granted and spends one token if one is left; an advance adds seconds * rate, capped at capacity, with granted None. first_mismatch(make_bucket, capacity, rate, ops) applies ops to make_bucket(capacity, rate) and returns the index of the first operation whose try_take() answer or .tokens afterwards differs from the model, or None. shrink(ops, still_fails) repeatedly takes any one-step-smaller candidate that still fails (one operation removed, or one advance lowered by 1 second) until none does, without changing ops. find_counterexample(make_bucket, capacity, rate, seed, runs=200, max_len=30) generates up to runs lists from random.Random(seed) and returns the first failing one, shrunk, or None.",
  "expectedFunction": "find_counterexample",
  "hints": [
    "Keep the model whole-number and boring: it is the thing you trust.",
    "Compare both the answer and the tokens. A bucket can count right and still say yes when it should say no.",
    "Shrinking is a loop: try every one-step-smaller candidate; take the first that still fails; start again. Stop when none fails.",
    "Never call the random module directly: a private random.Random(seed) is what makes a failure reproducible."
  ],
  "timeLimitSeconds": 15,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "model",
      "name": "Reference model",
      "description": "The model grants, refuses, refills and caps as a token bucket should.",
      "visibility": "public",
      "testId": "fc_model",
      "points": 10
    },
    {
      "id": "mismatch",
      "name": "First mismatch",
      "description": "Finds the first operation where the bucket's answer or tokens differ from the model.",
      "visibility": "public",
      "testId": "fc_first_mismatch",
      "points": 15
    },
    {
      "id": "generate",
      "name": "Generated sequences",
      "description": "Seeded, bounded, and covering every operation and duration, including empty lists.",
      "visibility": "public",
      "testId": "fc_generate_ops",
      "points": 10
    },
    {
      "id": "shrink",
      "name": "Shrinking",
      "description": "Removes operations and shortens advances, one step at a time, without touching the input.",
      "visibility": "public",
      "testId": "fc_shrink",
      "points": 15
    },
    {
      "id": "correct",
      "name": "Correct bucket passes",
      "description": "A correct bucket survives every seed; a broken one is found.",
      "visibility": "hidden",
      "testId": "fc_correct_bucket_passes",
      "points": 10
    },
    {
      "id": "impostors",
      "name": "Impostors found",
      "description": "Six broken buckets are caught, and each reported case really fails.",
      "visibility": "hidden",
      "testId": "fc_impostors_found",
      "points": 15
    },
    {
      "id": "minimal",
      "name": "Minimal counterexamples",
      "description": "Every reported case is one-step minimal.",
      "visibility": "hidden",
      "testId": "fc_counterexamples_minimal",
      "points": 15
    },
    {
      "id": "reproducible",
      "name": "Reproducible",
      "description": "The same seed gives the same counterexample, and the global generator is untouched.",
      "visibility": "hidden",
      "testId": "fc_reproducible",
      "points": 10
    }
  ],
  "tags": [
    "property-based-testing",
    "testing",
    "shrinking",
    "token-bucket"
  ]
});
