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
    missing: dict[str, str]  # "not-configured", "timeout", "error", "invalid", "stale" or "deadline"

    @property
    def complete(self) -> bool:
        return not self.missing


Provider = Callable[[], Awaitable[Reading]]


async def assemble(expected: Sequence[str], providers: Mapping[str, Provider], *,
                   timeout: float, deadline: float, max_age: float,
                   clock: Callable[[], float]) -> Report:
    # TODO: validate (ValueError): expected is non-empty and unique; timeout and deadline
    # are positive numbers; max_age is a number >= 0 (no bools).
    # TODO: call each expected, configured provider once, concurrently, each under its own
    # timeout, all under one overall deadline. Never call a provider that isn't expected.
    # Reasons: "not-configured", "timeout", "error" (ProviderError or ConnectionError),
    # "invalid" (not a Reading), "stale" (older than max_age by clock()), "deadline".
    # Any other exception is a bug: let it propagate and cancel the calls still running.
    # Don't swallow cancellation. If no data at all, raise NoSourcesError(missing).
    raise NotImplementedError
