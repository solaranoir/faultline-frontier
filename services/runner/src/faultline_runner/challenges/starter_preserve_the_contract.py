from collections.abc import Callable
from functools import wraps  # noqa: F401 (you will need it)
from typing import Any, ParamSpec, TypeVar

P = ParamSpec("P")
R = TypeVar("R")


def retry(
    times: int, on: tuple[type[BaseException], ...]
) -> Callable[[Callable[P, R]], Callable[P, R]]:
    """A decorator factory. The decorated function is called up to `times`
    attempts in total. An exception that is an instance of one of `on` causes
    another attempt; after the last attempt it is raised. Any other exception
    is raised at once, without another attempt. The arguments reach the
    function unchanged, and its result is returned unchanged.

    Raise ValueError at once (when retry(...) is called) if times is not an
    int of at least 1 (bool is not accepted) or `on` is empty. The wrapper
    keeps the function's __name__, __doc__, __wrapped__ and inspect.signature.
    """
    pass


def audited(
    log: list[tuple[str, tuple[Any, ...], dict[str, Any]]],
) -> Callable[[Callable[P, R]], Callable[P, R]]:
    """A decorator factory. Before each call, append (function name, args,
    kwargs) to log, with args as a tuple and kwargs as a dict. Then call the
    function and return its result; exceptions propagate. Keep metadata as retry
    does."""
    pass
