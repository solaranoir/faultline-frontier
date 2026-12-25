import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Test the Assumptions: The Token-Bucket Boundary Testing Lab (issue 343): the required token-bucket lab, graded by running the learner's checks against correct and defective buckets. */
export const testTheBucketChallenge = CodingChallengeSchema.parse({
  "id": "challenge-test-the-bucket",
  "title": "Test the Bucket: Boundary Checks That Catch Mutants",
  "description": "Write the checks for a given token-bucket rate limiter. The grader runs them on two correct buckets, which must pass, and on ten defective buckets, each of which must fail at least one check.",
  "difficulty": "advanced",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Test the Assumptions: the token-bucket boundary testing lab.\n\nTokenBucket and FakeClock are given; don't change them. Your job is CHECKS: a list of\ncheck functions that together pin down the bucket's contract, so that a bucket that\nbreaks any part of it fails at least one check.\n\nThe contract (capacity 10 and refill 2 per second in the examples):\n- A new bucket holds capacity tokens. allow() takes one token and returns True, or\n  returns False and takes nothing when less than one token is left.\n- Tokens accrue continuously at refill_per_second, fractions included, and never\n  above capacity. Exactly one token is enough.\n- No time passing adds nothing, however often allow() is called.\n- A clock that goes backwards adds nothing, and when it comes forward again only time\n  beyond the latest reading counts.\n- Buckets are independent.\n\nEach check is called as check(make, clock): make(capacity=10, rate=2) returns a new\nbucket on that FakeClock, and clock.advance(seconds) moves time. Use only allow() and\nthe clock: the grader also runs your checks on a correct bucket with different\ninternals, and on ten defective ones. A check fails by raising (assert is fine).\n\nThe grade: every check must pass on the correct buckets, and each defective bucket\nmust fail at least one check. A check that still raises NotImplementedError fails on\nthe correct bucket, so a half-finished list can't pass.\n\"\"\"\n\nclass TokenBucket:\n    \"\"\"Starts with capacity tokens; refill_per_second accrue continuously, capped at capacity.\"\"\"\n\n    def __init__(self, capacity, refill_per_second, clock):\n        self.capacity = capacity\n        self.rate = refill_per_second\n        self.clock = clock\n        self.tokens = float(capacity)\n        self.last = clock()\n\n    def _refill(self):\n        now = self.clock()\n        elapsed = max(0.0, now - self.last)  # a clock that goes backwards adds nothing\n        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)\n        self.last = max(self.last, now)\n\n    def allow(self):\n        self._refill()\n        if self.tokens >= 1:\n            self.tokens -= 1\n            return True\n        return False\n\n\nclass FakeClock:\n    def __init__(self, now=0.0):\n        self.now = now\n\n    def __call__(self):\n        return self.now\n\n    def advance(self, seconds):\n        self.now += seconds\n\n\ndef check_capacity(make, clock):\n    \"\"\"A new bucket accepts exactly capacity immediate requests.\"\"\"\n    raise NotImplementedError(\"write this check\")\n\n\ndef check_exhaustion(make, clock):\n    \"\"\"The request after the last token is rejected.\"\"\"\n    raise NotImplementedError(\"write this check\")\n\n\ndef check_exact_boundary(make, clock):\n    \"\"\"Exactly one accrued token is enough for one request.\"\"\"\n    raise NotImplementedError(\"write this check\")\n\n\ndef check_refill_rate(make, clock):\n    \"\"\"One second refills refill_per_second tokens.\"\"\"\n    raise NotImplementedError(\"write this check\")\n\n\ndef check_fractional_refill(make, clock):\n    \"\"\"Fractions of a token accumulate across steps.\"\"\"\n    raise NotImplementedError(\"write this check\")\n\n\ndef check_capacity_cap(make, clock):\n    \"\"\"A long wait refills to capacity and no further.\"\"\"\n    raise NotImplementedError(\"write this check\")\n\n\ndef check_zero_elapsed(make, clock):\n    \"\"\"Repeated calls with no time passing add nothing.\"\"\"\n    raise NotImplementedError(\"write this check\")\n\n\ndef check_backward_clock(make, clock):\n    \"\"\"A clock that goes backwards creates no tokens.\"\"\"\n    raise NotImplementedError(\"write this check\")\n\n\ndef check_recovery_after_regression(make, clock):\n    \"\"\"After a regression, only time beyond the latest reading counts.\"\"\"\n    raise NotImplementedError(\"write this check\")\n\n\ndef check_repeated_rejection(make, clock):\n    \"\"\"Rejected requests take nothing.\"\"\"\n    raise NotImplementedError(\"write this check\")\n\n\ndef check_independent_instances(make, clock):\n    \"\"\"Two buckets don't share tokens.\"\"\"\n    raise NotImplementedError(\"write this check\")\n\n\nCHECKS = [\n    check_capacity,\n    check_exhaustion,\n    check_exact_boundary,\n    check_refill_rate,\n    check_fractional_refill,\n    check_capacity_cap,\n    check_zero_elapsed,\n    check_backward_clock,\n    check_recovery_after_regression,\n    check_repeated_rejection,\n    check_independent_instances,\n]\n",
  "instructions": "TokenBucket and FakeClock are given; don't change them. Replace each placeholder in CHECKS with a check(make, clock) that pins down one part of the contract in the starter's docstring: capacity, exhaustion, the exact boundary, refill rate, fractional refill, the capacity cap, zero elapsed time, a backward clock, recovery after a regression, repeated rejections and independent buckets. make(capacity=10, rate=2) builds a bucket on that clock; clock.advance(seconds) moves time. Use only allow() and the clock. A check fails by raising. Placeholders raise NotImplementedError, which counts as failing on the correct bucket, so every check must be written. You may add checks; every check must pass on any correct bucket.",
  "expectedFunction": "CHECKS",
  "hints": [
    "Exhaust the bucket first in most checks, so the next result depends only on the refill.",
    "At 2 tokens per second, 0.5 s is exactly one token and 0.25 s is half of one.",
    "To test a clock regression, move the clock back, call allow(), then forward to the old reading: nothing should have been earned."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "correct",
      "name": "Correct buckets pass",
      "description": "Every check passes on two correct buckets with different internals; none is a placeholder.",
      "visibility": "public",
      "testId": "tb_correct_passes",
      "points": 10
    },
    {
      "id": "capacity",
      "name": "Capacity",
      "description": "A bucket that starts one token short fails a check.",
      "visibility": "public",
      "testId": "tb_capacity",
      "points": 9
    },
    {
      "id": "boundary",
      "name": "Exact boundary",
      "description": "A bucket that refuses exactly one token fails a check.",
      "visibility": "public",
      "testId": "tb_exact_boundary",
      "points": 9
    },
    {
      "id": "rate",
      "name": "Refill rate",
      "description": "A bucket that refills at the wrong rate fails a check.",
      "visibility": "public",
      "testId": "tb_refill_rate",
      "points": 9
    },
    {
      "id": "fraction",
      "name": "Fractional refill",
      "description": "A bucket that counts only whole seconds fails a check.",
      "visibility": "hidden",
      "testId": "tb_fractional_refill",
      "points": 9
    },
    {
      "id": "cap",
      "name": "Capacity cap",
      "description": "A bucket that refills past capacity fails a check.",
      "visibility": "hidden",
      "testId": "tb_capacity_cap",
      "points": 9
    },
    {
      "id": "zero",
      "name": "Zero elapsed time",
      "description": "A bucket that refills again with no time passing fails a check.",
      "visibility": "hidden",
      "testId": "tb_zero_elapsed",
      "points": 9
    },
    {
      "id": "backward",
      "name": "Backward clock",
      "description": "A bucket that earns tokens when the clock goes back fails a check.",
      "visibility": "hidden",
      "testId": "tb_backward_clock",
      "points": 9
    },
    {
      "id": "recovery",
      "name": "Recovery after a regression",
      "description": "A bucket that counts regained time twice fails a check.",
      "visibility": "hidden",
      "testId": "tb_clock_recovery",
      "points": 9
    },
    {
      "id": "rejection",
      "name": "Repeated rejection",
      "description": "A bucket whose rejections cost tokens fails a check.",
      "visibility": "hidden",
      "testId": "tb_repeated_rejection",
      "points": 9
    },
    {
      "id": "independent",
      "name": "Independent buckets",
      "description": "Buckets that share tokens fail a check.",
      "visibility": "hidden",
      "testId": "tb_independent_instances",
      "points": 9
    }
  ],
  "tags": [
    "rate-limiting",
    "boundary-testing",
    "mutation-testing",
    "fake-clock",
    "testing"
  ]
});
