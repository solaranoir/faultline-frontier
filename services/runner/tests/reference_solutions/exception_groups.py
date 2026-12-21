from collections.abc import Callable, Iterable
from typing import Any


def leaves(error: BaseException) -> list[BaseException]:
    if isinstance(error, BaseExceptionGroup):
        found: list[BaseException] = []
        for inner in error.exceptions:
            found.extend(leaves(inner))
        return found
    return [error]


def check_all(items: Iterable[Any], check: Callable[[Any], Any]) -> list[Any]:
    items = list(items)
    results: list[Any] = []
    errors: list[Exception] = []
    for item in items:
        try:
            results.append(check(item))
        except Exception as error:
            errors.append(error)
    if errors:
        raise ExceptionGroup(f"{len(errors)} of {len(items)} checks failed", errors)
    return results


def import_batch(items: Iterable[Any], check: Callable[[Any], Any]) -> tuple[list[Any], list[str]]:
    try:
        return check_all(items, check), []
    except* ValueError as group:
        reasons = [str(error) for error in leaves(group)]
    return [], reasons
