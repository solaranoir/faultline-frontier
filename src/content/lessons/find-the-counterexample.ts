import { LessonSchema } from "../../schemas/lesson";

/** Find the Counterexample (issue 337): property-based testing with Hypothesis, a reference model, shrinking, and the same idea in the standard library. */
export const findTheCounterexampleLesson = LessonSchema.parse({
  id: "lesson-find-the-counterexample",
  slug: "find-the-counterexample",
  title: "Find the Counterexample: Property-Based Testing",
  summary:
    "Example tests check the cases you thought of. Property tests generate the ones you didn't, compare each step against a simple model, and shrink a failure to its smallest form. Learn where weak properties let broken code through, and build the same loop with the standard library.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-find-the-counterexample",
  estimatedMinutes: 35,
  learningObjectives: [
    "Contrast example tests with property tests, and write strategies for generated operation sequences.",
    "Show that bounds-only invariants accept broken implementations, and replace them with transition properties and a reference model.",
    "Read a shrunk counterexample, and reproduce a failure from a seed.",
    "Build a seeded generator, a model comparison and a shrinker without Hypothesis.",
  ],
  prerequisites: [
    "When Clocks Disagree: Wall, Monotonic, and Logical Time",
    "Leave No Trace: pytest Fixtures and Resource Lifecycle",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Outpost's rate limiter, a token bucket, passed its property tests for months. Then a refactor made every advance refill the whole bucket, and the tests stayed green. The properties were true of the broken bucket too. Find out what a property has to say before it can catch a bug, and how to get the smallest failing case when it does.",
    },
    {
      type: "text",
      content:
        "1. Examples and properties. An example test fixes an input and an expected output: take twice from a bucket of capacity 1, and the second take is refused. A property states something true for every input in a space, and a library generates inputs to try to break it: for any sequence of takes and advances, the bucket behaves like a simple model. Examples document the cases you know; properties hunt for the ones you don't. Keep both.",
    },
    {
      type: "text",
      content:
        "2. Properties that can't fail. The original tests generated operation sequences with Hypothesis strategies (st.lists, st.one_of, st.tuples, st.floats) and checked two invariants after each step: tokens stay between 0 and capacity, and time never removes tokens. Both are true of a correct bucket. They are also true of a bucket that never spends a token, and of one that refills to full on any advance.",
    },
    {
      type: "code",
      language: "python",
      code: `"""The token bucket from the original lesson, and two impostors."""


class TokenBucket:
    def __init__(self, capacity: int, refill_per_second: float) -> None:
        self.capacity = capacity
        self.rate = refill_per_second
        self.tokens = float(capacity)

    def advance(self, seconds: float) -> None:
        self.tokens = min(self.capacity, self.tokens + seconds * self.rate)

    def try_take(self) -> bool:
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False


class NeverEmpties(TokenBucket):
    """Says yes to every request and never spends a token."""

    def try_take(self) -> bool:
        return True


class RefillsToFull(TokenBucket):
    """Any advance at all, however short, refills the whole bucket."""

    def advance(self, seconds: float) -> None:
        if seconds > 0:
            self.tokens = float(self.capacity)`,
      explanation:
        "The real bucket and two impostors. NeverEmpties grants everything; RefillsToFull ignores the refill rate.",
    },
    {
      type: "code",
      language: "python",
      code: `"""The original properties, which both impostors satisfy."""

from hypothesis import given, settings
from hypothesis import strategies as st

from bucket import NeverEmpties, RefillsToFull, TokenBucket

operations = st.lists(
    st.one_of(
        st.just(("take", 0.0)),
        st.tuples(st.just("advance"), st.floats(min_value=0, max_value=60)),
    ),
    max_size=200,
)


def weak_properties_hold(cls, capacity, rate, ops):
    bucket = cls(capacity, rate)
    for op, seconds in ops:
        before = bucket.tokens
        if op == "take":
            bucket.try_take()
        else:
            bucket.advance(seconds)
            assert bucket.tokens >= before  # time never removes tokens
        assert 0 <= bucket.tokens <= capacity  # never negative, never over


@settings(derandomize=True, database=None)
@given(
    cls=st.sampled_from([TokenBucket, NeverEmpties, RefillsToFull]),
    capacity=st.integers(min_value=1, max_value=100),
    rate=st.floats(min_value=0.1, max_value=50),
    ops=operations,
)
def test_weak_properties_cannot_tell_the_impostors_apart(cls, capacity, rate, ops):
    weak_properties_hold(cls, capacity, rate, ops)  # passes for all three`,
      explanation:
        "The same test runs against all three classes and passes for each. Bounds are necessary, not sufficient: they say where the value may be, not how it should change.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "This lesson's Hypothesis examples were run with Hypothesis 6.177.3. The Proving Grounds sandbox doesn't include Hypothesis, so the graded lab uses the standard library; install hypothesis as a dev dependency in your own project before writing tests that import it.",
    },
    {
      type: "text",
      content:
        "3. Transition properties and a reference model. Say what each operation must do: a granted take spends exactly one token; a refused take happens only when fewer than one is left; an advance adds seconds times rate, capped at capacity. The simplest way to say all of that at once is a reference model: a deliberately boring implementation (whole tokens, integer seconds) that you trust because it's too simple to be wrong, run in lockstep with the real one. Compare the answer and the state after every operation.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Properties about each transition, and a reference model, catch both."""

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from bucket import NeverEmpties, RefillsToFull, TokenBucket

operations = st.lists(
    st.one_of(
        st.just(("take", 0)),
        st.tuples(st.just("advance"), st.integers(min_value=0, max_value=10)),
    ),
    max_size=50,
)


def model(capacity: int, rate: int, ops):
    """Whole tokens only, integer seconds and rate: simple enough to trust."""
    tokens, results = capacity, []
    for op, seconds in ops:
        if op == "take":
            granted = tokens >= 1
            tokens -= granted
            results.append(granted)
        else:
            tokens = min(capacity, tokens + seconds * rate)
            results.append(None)
    return results


def behaves_like_the_model(cls, capacity, rate, ops):
    bucket = cls(capacity, rate)
    for (op, seconds), expected in zip(ops, model(capacity, rate, ops), strict=True):
        before = bucket.tokens
        if op == "take":
            granted = bucket.try_take()
            assert granted == expected
            assert bucket.tokens == before - granted  # a grant spends exactly one
        else:
            bucket.advance(seconds)
            assert bucket.tokens == min(capacity, before + seconds * rate)


def check(cls):
    @settings(derandomize=True, database=None, max_examples=300)
    @given(
        capacity=st.integers(min_value=1, max_value=5),
        rate=st.integers(min_value=0, max_value=3),
        ops=operations,
    )
    def run(capacity, rate, ops):
        behaves_like_the_model(cls, capacity, rate, ops)

    run()


def test_the_real_bucket_matches_the_model():
    check(TokenBucket)


@pytest.mark.parametrize("impostor", [NeverEmpties, RefillsToFull])
def test_each_impostor_is_caught(impostor):
    with pytest.raises(AssertionError):
        check(impostor)`,
      explanation:
        "derandomize=True and database=None make the run deterministic for a lesson. Both impostors fail; the real bucket passes 300 generated sequences.",
    },
    {
      type: "text",
      content:
        "4. Shrinking and reproducibility. A generated failure is usually long and noisy. Hypothesis shrinks it: it keeps trying smaller and simpler versions of the failing input, keeping any that still fail, until nothing smaller fails. What it reports is the essence of the bug. To reproduce a failure, Hypothesis saves failing examples in its database and replays them first on the next run; @example pins one permanently as a regression test, and @seed or derandomize makes a run repeatable in CI.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Hypothesis shrinks a failure to the smallest input that still fails."""

from hypothesis import find, settings
from hypothesis import strategies as st

from bucket import NeverEmpties, RefillsToFull
from test_ex2_behaviour import behaves_like_the_model, operations

cases = st.tuples(
    st.integers(min_value=1, max_value=5), st.integers(min_value=0, max_value=3), operations
)


def fails(cls):
    def condition(case):
        capacity, rate, ops = case
        try:
            behaves_like_the_model(cls, capacity, rate, ops)
        except AssertionError:
            return True
        return False

    return condition


def test_never_empties_shrinks_to_one_take():
    smallest = find(cases, fails(NeverEmpties), settings=settings(database=None))
    assert smallest == (1, 0, [("take", 0)])  # granted, but no token was spent


def test_refills_to_full_shrinks_to_take_then_a_short_advance():
    smallest = find(cases, fails(RefillsToFull), settings=settings(database=None))
    assert smallest == (1, 0, [("take", 0), ("advance", 1)])  # rate 0, yet refilled`,
      explanation:
        "find() returns the minimal input that satisfies a condition. NeverEmpties shrinks to one take on a bucket of capacity 1: granted, but no token spent. RefillsToFull shrinks to a take followed by a one-second advance at rate 0.",
    },
    {
      type: "text",
      content:
        "5. The same loop without the library. Property-based testing is three parts: generate inputs from a seed, check each against a model, and shrink a failure. All three fit in the standard library. Draw every choice from a private random.Random(seed), so a seed reproduces a run and nothing else in the process disturbs it. Shrink by trying every one-step-smaller candidate (one operation removed, one advance shortened) and keeping the first that still fails, until none does. Hypothesis is far better at generation and shrinking; writing a small version shows what it does for you.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Property-based testing in the standard library: generate, compare, shrink."""

import random

Op = tuple[str, int]  # ("take", 0) or ("advance", seconds)


def generate_ops(rng: random.Random, max_len: int) -> list[Op]:
    ops: list[Op] = []
    for _ in range(rng.randint(0, max_len)):
        ops.append(("take", 0) if rng.random() < 0.5 else ("advance", rng.randint(0, 10)))
    return ops


def model(capacity: int, rate: int, ops: list[Op]) -> list[tuple[bool | None, int]]:
    """What a correct bucket does: (granted or None, tokens after) per operation."""
    tokens, out = capacity, []
    for op, seconds in ops:
        if op == "take":
            granted = tokens >= 1
            tokens -= granted
            out.append((granted, tokens))
        else:
            tokens = min(capacity, tokens + seconds * rate)
            out.append((None, tokens))
    return out


def first_mismatch(make_bucket, capacity: int, rate: int, ops: list[Op]) -> int | None:
    bucket = make_bucket(capacity, rate)
    for i, ((op, seconds), (granted, tokens)) in enumerate(
        zip(ops, model(capacity, rate, ops), strict=True)
    ):
        got = bucket.try_take() if op == "take" else bucket.advance(seconds)
        if got != granted or bucket.tokens != tokens:
            return i
    return None


def shrink(ops: list[Op], still_fails) -> list[Op]:
    """Remove operations, then shorten advances, while the failure remains."""
    current = list(ops)
    while True:
        smaller = [current[:i] + current[i + 1 :] for i in range(len(current))]
        smaller += [
            current[:i] + [("advance", s - 1)] + current[i + 1 :]
            for i, (op, s) in enumerate(current)
            if op == "advance" and s > 0
        ]
        for candidate in smaller:
            if still_fails(candidate):
                current = candidate
                break
        else:
            return current  # no single step makes it smaller: 1-minimal


def find_counterexample(make_bucket, capacity, rate, seed, runs=200, max_len=30):
    rng = random.Random(seed)  # the seed makes every failure reproducible
    for _ in range(runs):
        ops = generate_ops(rng, max_len)
        if first_mismatch(make_bucket, capacity, rate, ops) is not None:
            return shrink(
                ops, lambda c: first_mismatch(make_bucket, capacity, rate, c) is not None
            )
    return None`,
      explanation:
        "first_mismatch compares both the answer and the tokens: a bucket that counts correctly but says yes when empty is still wrong.",
    },
    {
      type: "code",
      language: "python",
      code: `"""The same idea without Hypothesis: seeded runs, a model, and a shrinker."""

from bucket import NeverEmpties, RefillsToFull, TokenBucket
from proptest import find_counterexample


def test_the_real_bucket_survives_many_seeded_runs():
    for seed in range(20):
        assert find_counterexample(TokenBucket, 3, 1, seed) is None


def test_impostors_are_found_and_shrunk():
    assert find_counterexample(NeverEmpties, 3, 1, seed=1) == [("take", 0)]
    # One take and one second ends full either way (2 + 1 = 3), so it takes two
    # takes before a refill to full differs from one token a second.
    assert find_counterexample(RefillsToFull, 3, 1, seed=1) == [
        ("take", 0),
        ("take", 0),
        ("advance", 1),
    ]


def test_the_same_seed_gives_the_same_counterexample():
    assert find_counterexample(NeverEmpties, 3, 1, 7) == find_counterexample(
        NeverEmpties, 3, 1, 7
    )`,
      explanation:
        "RefillsToFull needs two takes before an advance to show its bug at capacity 3: after one take, one second at one token a second refills to full anyway, so the shrinker can't remove the second take.",
    },
    {
      type: "text",
      content:
        "20-MINUTE LAB: Find the Counterexample, a graded challenge in the Proving Grounds. Implement generate_ops, model, first_mismatch, shrink and find_counterexample. Hidden tests run six broken buckets through your search, check that every reported case really fails and is one-step minimal, and check that the same seed gives the same counterexample without touching the global random generator.",
    },
    {
      type: "text",
      content:
        "6. Debrief. A property that only bounds a value is true of many wrong implementations. Say how each operation changes the state, and the simplest complete statement is a reference model run in lockstep. Shrinking turns a random failure into a minimal one, and seeds and saved examples make it reproducible. When a dependency isn't available where tests run, the idea still is: a seeded generator, a model and a shrinker fit in a page.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Your property tests pass, but a bug reached production. What went wrong? Usually the properties were too weak: invariants like 'never negative' and 'never above capacity' that a broken implementation also satisfies. Check each property against a deliberately broken version; if it passes, the property isn't saying enough. Strengthen it with transition properties or a reference model, make sure the generators reach the interesting states (an empty bucket, zero-length advances), and pin the production case as an explicit example.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A property is only as strong as the broken code it rejects. Before trusting one, show that it fails on a wrong implementation.",
    },
  ],
  simulationId: "sim-find-the-counterexample",
  quizId: "quiz-find-the-counterexample",
  tags: ["property-based-testing", "hypothesis", "shrinking", "token-bucket", "testing"],
  published: true,
  version: 1,
});
