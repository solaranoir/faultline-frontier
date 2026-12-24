"""Property-based testing in the standard library: generate, compare, shrink."""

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
            [*current[:i], ("advance", s - 1), *current[i + 1 :]]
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
    rng = random.Random(seed)  # noqa: S311 (the seed makes every failure reproducible)
    for _ in range(runs):
        ops = generate_ops(rng, max_len)
        if first_mismatch(make_bucket, capacity, rate, ops) is not None:
            return shrink(ops, lambda c: first_mismatch(make_bucket, capacity, rate, c) is not None)
    return None
