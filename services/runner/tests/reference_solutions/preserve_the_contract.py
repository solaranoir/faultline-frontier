from collections.abc import Callable
from functools import wraps
from typing import Any, ParamSpec, TypeVar

P = ParamSpec("P")
R = TypeVar("R")


def retry(
    times: int, on: tuple[type[BaseException], ...]
) -> Callable[[Callable[P, R]], Callable[P, R]]:
    if type(times) is not int or times < 1:
        raise ValueError(f"times must be an int of at least 1, not {times!r}")
    if not on:
        raise ValueError("on must name at least one exception type")

    def decorate(func: Callable[P, R]) -> Callable[P, R]:
        @wraps(func)
        def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
            for attempt in range(1, times + 1):
                try:
                    return func(*args, **kwargs)
                except on:
                    if attempt == times:
                        raise
            raise AssertionError("unreachable")

        return wrapper

    return decorate


def audited(
    log: list[tuple[str, tuple[Any, ...], dict[str, Any]]],
) -> Callable[[Callable[P, R]], Callable[P, R]]:
    def decorate(func: Callable[P, R]) -> Callable[P, R]:
        @wraps(func)
        def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
            log.append((func.__name__, tuple(args), dict(kwargs)))
            return func(*args, **kwargs)

        return wrapper

    return decorate
