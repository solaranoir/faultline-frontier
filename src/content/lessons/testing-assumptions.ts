import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 10 (October 25, 2026). Issue #19; refactored in issue 343 into the token-bucket testing lab. */
export const testingAssumptionsLesson = LessonSchema.parse({
  id: "lesson-testing-assumptions-01",
  slug: "testing-assumptions",
  title: "Test the Assumptions: The Token-Bucket Boundary Testing Lab",
  summary:
    "A token-bucket rate limiter, an injected fake clock and a written contract. Write the checks that pin down capacity, refill, fractional accrual, the cap, a clock that goes backwards and independent buckets, then prove them against ten defective buckets.",
  category: "distributed-systems",
  difficulty: "advanced",
  codingChallengeId: "challenge-test-the-bucket",
  estimatedMinutes: 35,
  learningObjectives: [
    "Write a behavioural contract for a rate limiter before writing tests for it.",
    "Test exact acceptance boundaries, refill rate, fractional accumulation, capacity caps, zero elapsed time and clock regression with an injected clock.",
    "Show that a suite catches meaningful mutations, and that an unfinished suite can't pass.",
    "Keep checks to public behaviour so they hold for any correct implementation.",
  ],
  prerequisites: [
    "The Mutant in the Machine: Mutation Testing and Assertion Effectiveness",
    "Find the Counterexample: Property-Based Testing",
    "When Clocks Disagree: Wall, Monotonic, and Logical Time",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Every design rests on assumptions, and the last four lessons tested some of them: that load spreads (The Crowded Claim), that old and new code can share a schema (Rebuilding the Bridge), that inputs respect their bounds (Terms of Entry), and that a green suite would notice a bug (The Mutant in the Machine). This lab puts them together on one small component: a token-bucket rate limiter, a fake clock, and a suite you write and then prove.",
    },
    {
      type: "text",
      content:
        "1. The contract first. Tests can only be as precise as the behaviour they check, so write it down. A new bucket holds capacity tokens. allow() takes one token and returns True, or returns False and takes nothing when less than one token is left; exactly one token is enough. Tokens accrue continuously at refill_per_second, fractions included, never above capacity. No time passing adds nothing, however often allow() is called. A clock that goes backwards adds nothing, and when it comes forward again only time beyond the latest reading counts. Two buckets never share tokens. The implementation below is given and correct; the clock is injected so tests control time instead of sleeping.",
    },
    {
      type: "code",
      language: "python",
      code: `class TokenBucket:
    """Starts with capacity tokens; refill_per_second accrue continuously,
    capped at capacity."""

    def __init__(self, capacity, refill_per_second, clock):
        self.capacity = capacity
        self.rate = refill_per_second
        self.clock = clock
        self.tokens = float(capacity)
        self.last = clock()

    def _refill(self):
        now = self.clock()
        elapsed = max(
            0.0, now - self.last
        )  # a clock that goes backwards adds nothing
        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)
        self.last = max(self.last, now)

    def allow(self):
        self._refill()
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False


class FakeClock:
    def __init__(self, now=0.0):
        self.now = now

    def __call__(self):
        return self.now

    def advance(self, seconds):
        self.now += seconds`,
      explanation:
        "TokenBucket is unchanged from the original lab. max(0.0, now - last) ignores a backwards clock, min() caps the refill, and last = max(last, now) makes sure regained time is not counted twice.",
    },
    {
      type: "text",
      content:
        "2. A check, a mutant, and an honest incomplete state. A check is a function check(make, clock): it builds a bucket, drives the clock and asserts. The real test of a check is a mutant it should kill. Changing tokens >= 1 to > 1 looks like a refill bug, but it shows up as the tenth immediate request being refused, because that request takes exactly the last token. Unfinished checks must fail, not pass: the original lab's test bodies were ..., and an empty test passes every implementation, which made an unwritten suite look complete. Here each placeholder raises NotImplementedError, so it fails on the correct bucket until it is written.",
    },
    {
      type: "code",
      language: "python",
      code: `from bucket import FakeClock, TokenBucket


class StrictBoundary(TokenBucket):  # a mutant: > instead of >=
    def allow(self):
        self._refill()
        if self.tokens > 1:
            self.tokens -= 1
            return True
        return False


def check_last_token(make, clock):
    bucket = make()
    assert [bucket.allow() for _ in range(10)] == [
        True
    ] * 10  # the 10th takes exactly 1.0
    assert bucket.allow() is False


def failures(bucket_class, checks):
    failed = []
    for check in checks:
        clock = FakeClock()
        try:
            check(
                lambda capacity=10, rate=2: bucket_class(
                    capacity, rate, clock
                ),
                clock,
            )
        except Exception:
            failed.append(check.__name__)
    return failed


def test_the_check_passes_on_the_real_bucket_and_kills_the_mutant():
    assert failures(TokenBucket, [check_last_token]) == []
    assert failures(StrictBoundary, [check_last_token]) == [
        "check_last_token"
    ]


def test_a_placeholder_is_a_failure_not_a_pass():
    def check_capacity(make, clock):
        raise NotImplementedError("write this check")

    def check_nothing(make, clock): ...

    assert failures(TokenBucket, [check_capacity]) == ["check_capacity"]
    assert (
        failures(StrictBoundary, [check_nothing]) == []
    )  # an empty body passes everything`,
      explanation:
        "failures() is a miniature of the grader: each check runs on a fresh clock, and any exception counts as a failure. The second test shows why placeholders raise: a check with an empty body passes on everything, mutants included.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Use only allow() and the clock in your checks. A check that reads bucket.tokens is tied to one implementation: the grader also runs your checks on a correct bucket with different internals, and a check that peeks fails there. Behavioural checks survive refactoring; structural ones don't.",
    },
    {
      type: "text",
      content:
        "35-MINUTE LAB: Test the Bucket, a required graded challenge in the Proving Grounds. Replace the eleven placeholder checks: capacity, exhaustion, the exact boundary, refill rate, fractional refill, the capacity cap, zero elapsed time, a backward clock, recovery after a regression, repeated rejections, and independent buckets. The grader runs your checks on two correct buckets, which must pass every check, and on ten defective buckets, each of which must fail at least one. Running mutmut against the bucket locally is optional.",
    },
    {
      type: "text",
      content:
        "3. Debrief. The lab turns the module's question, would my tests notice?, into a grade. The contract made each check precise. The fake clock made time a test input, including the awkward cases: no time, fractions of a token, and time running backwards. The defective buckets are the mutation test, chosen by hand so that each one is a mistake someone could really make. If a defective bucket survives, a sentence of the contract has no check.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: How would you test a rate limiter? Write the contract first: capacity, refill rate, cap, what one request costs, what a rejection costs, behaviour when the clock jumps. Inject the clock so tests can advance time precisely, including zero and backwards. Test the exact boundaries (the last token, exactly one refilled token) and independent instances. Then check the suite against deliberate bugs, by hand or with a mutation tool, to show it would catch them.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Test the assumptions your architecture depends on, not just the functions you have written. A partitioning strategy assumes even load, a migration assumes backward compatibility, and a test suite assumes it would notice a bug. Check each one directly.",
    },
  ],
  simulationId: "sim-testing-assumptions-01",
  quizId: "quiz-testing-assumptions-01",
  tags: ["rate-limiting", "boundary-testing", "mutation-testing", "fake-clock", "testing"],
  published: true,
  version: 2,
});
