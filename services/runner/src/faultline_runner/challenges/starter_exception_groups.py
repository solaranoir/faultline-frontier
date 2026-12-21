from collections.abc import Callable, Iterable
from typing import Any


def leaves(error: BaseException) -> list[BaseException]:
    """Every non-group exception inside error, in order, through any nesting.

    A plain exception is its own only leaf.
    """
    pass


def check_all(items: Iterable[Any], check: Callable[[Any], Any]) -> list[Any]:
    """Call check(item) for every item, even after some have failed.

    - If none fail, return the results in item order.
    - Otherwise raise ExceptionGroup containing every Exception raised, in
      item order, with a message like "2 of 5 checks failed".
    - Only collect Exception: anything else (KeyboardInterrupt,
      CancelledError) propagates at once.
    """
    pass


def import_batch(items: Iterable[Any], check: Callable[[Any], Any]) -> tuple[list[Any], list[str]]:
    """Validate a batch all-or-nothing with check_all().

    - All valid: return (results, []).
    - ValueError is an expected, per-record problem: if every failure is a
      ValueError (at any nesting depth), return ([], reasons), where reasons
      is str() of each ValueError leaf, in order.
    - Any other failure is unexpected: it must propagate in an exception
      group that does not contain the ValueErrors. Use except*.
    """
    pass
