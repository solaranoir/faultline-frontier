import random

Op = tuple[str, int]  # ("take", 0) or ("advance", seconds), seconds an int from 0 to 10


def generate_ops(rng: random.Random, max_len: int) -> list[Op]:
    """Return between 0 and max_len operations, drawing every choice from rng
    (never from the random module directly), so a seed reproduces a run."""
    pass


def model(capacity: int, rate: int, ops: list[Op]) -> list[tuple[bool | None, int]]:
    """The reference: a bucket that starts full with `capacity` whole tokens.
    For each operation return (granted, tokens after): a take is granted and
    spends one token if at least one is left; an advance of s seconds adds
    s * rate tokens, up to capacity, and its granted value is None."""
    pass


def first_mismatch(make_bucket, capacity: int, rate: int, ops: list[Op]) -> int | None:
    """Build make_bucket(capacity, rate), apply ops in order, and return the
    index of the first operation where its try_take() result (for a take) or
    its .tokens afterwards differs from the model. None if it never differs."""
    pass


def shrink(ops: list[Op], still_fails) -> list[Op]:
    """Starting from a failing list, keep taking any smaller candidate that
    still fails: one operation removed, or one advance's seconds lowered by 1.
    Stop when no such candidate fails. Never call still_fails on a list that
    is not one of these candidates. Return the result; don't change ops."""
    pass


def find_counterexample(make_bucket, capacity, rate, seed, runs=200, max_len=30):
    """Generate up to `runs` operation lists from random.Random(seed). Return the
    first failing one, shrunk, or None if none fails."""
    pass
