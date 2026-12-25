"""Report What's Missing: partial results with a completeness contract (issue 324).

The expected sources come from the report's contract, not from whichever
providers happen to be configured or to answer. Every expected source ends up
in data or in missing, with a reason.
"""

import asyncio
from collections.abc import Awaitable, Callable, Mapping, Sequence
from dataclasses import dataclass


class ProviderError(Exception):
    """An expected, recoverable failure reported by a provider."""


class NoSourcesError(Exception):
    """The all-providers-failed policy: a report with no data is an error, not a result."""

    def __init__(self, missing: dict[str, str]) -> None:
        super().__init__(f"every expected source is missing: {missing}")
        self.missing = missing


@dataclass(frozen=True)
class Reading:
    value: object
    as_of: float  # when the provider measured it, on the injected clock


@dataclass
class Report:
    data: dict[str, object]
    missing: dict[
        str, str
    ]  # "not-configured", "timeout", "error", "invalid", "stale" or "deadline"

    @property
    def complete(self) -> bool:
        return not self.missing


Provider = Callable[[], Awaitable[Reading]]


async def assemble(
    expected: Sequence[str],
    providers: Mapping[str, Provider],
    *,
    timeout: float,
    deadline: float,
    max_age: float,
    clock: Callable[[], float],
) -> Report:
    names = list(expected)
    if not names or len(set(names)) != len(names):
        raise ValueError("expected sources must be non-empty and unique")
    for label, number, low in (("timeout", timeout, 0), ("deadline", deadline, 0)):
        if isinstance(number, bool) or not isinstance(number, int | float) or number <= low:
            raise ValueError(f"{label} must be a positive number")
    if isinstance(max_age, bool) or not isinstance(max_age, int | float) or max_age < 0:
        raise ValueError("max_age must be a number of at least 0")

    async def call(name: str) -> tuple[object, str | None]:
        try:
            async with asyncio.timeout(timeout):
                reading = await providers[name]()
        except TimeoutError:
            return None, "timeout"
        except (ProviderError, ConnectionError):
            return None, "error"
        # Anything else is a bug: let it propagate.
        if not isinstance(reading, Reading):
            return None, "invalid"
        if clock() - reading.as_of > max_age:
            return None, "stale"
        return reading.value, None

    tasks = {name: asyncio.create_task(call(name)) for name in names if name in providers}
    pending: set[asyncio.Task] = set()
    try:
        if tasks:
            done, pending = await asyncio.wait(
                tasks.values(), timeout=deadline, return_when=asyncio.FIRST_EXCEPTION
            )
            for task in done:
                if task.exception() is not None:
                    raise task.exception()
    finally:
        for task in tasks.values():
            task.cancel()  # a no-op for finished tasks; stops stragglers on every exit path
        await asyncio.gather(*tasks.values(), return_exceptions=True)

    data: dict[str, object] = {}
    missing: dict[str, str] = {}
    for name in names:
        if name not in tasks:
            missing[name] = "not-configured"
        elif tasks[name] in pending:
            missing[name] = "deadline"
        else:
            value, reason = tasks[name].result()
            if reason is None:
                data[name] = value
            else:
                missing[name] = reason
    if not data:
        raise NoSourcesError(missing)
    return Report(data, missing)
