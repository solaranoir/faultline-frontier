"""Grading tests for challenge-warmup-timeout. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import asyncio
import time

import pytest
from solution import call_with_timeout


def test_warmup_timeout_fast_result():
    async def quick():
        await asyncio.sleep(0)
        return "reply"

    assert asyncio.run(call_with_timeout(quick, 1.0, fallback="cached")) == "reply"


def test_warmup_timeout_slow_returns_fallback():
    async def stuck():
        await asyncio.sleep(30)
        return "too late"

    started = time.monotonic()
    result = asyncio.run(call_with_timeout(stuck, 0.05, fallback="cached"))
    elapsed = time.monotonic() - started
    assert result == "cached"
    assert elapsed < 1.0, f"waited {elapsed:.2f}s for a 0.05s timeout"


def test_warmup_timeout_cancels_slow_operation():
    events: list[str] = []

    async def stuck():
        try:
            await asyncio.sleep(30)
        except asyncio.CancelledError:
            events.append("cancelled")
            raise

    async def scenario():
        result = await call_with_timeout(stuck, 0.05, fallback=None)
        events.append("returned")
        return result

    assert asyncio.run(scenario()) is None
    assert events == ["cancelled", "returned"], (
        "the slow operation must be cancelled before returning"
    )


def test_warmup_timeout_errors_propagate():
    async def broken():
        raise ValueError("bad payload")

    with pytest.raises(ValueError, match="bad payload"):
        asyncio.run(call_with_timeout(broken, 1.0, fallback="cached"))


def test_warmup_timeout_caller_cancellation():
    async def stuck():
        await asyncio.sleep(30)

    async def scenario():
        task = asyncio.create_task(call_with_timeout(stuck, 10.0, fallback="cached"))
        await asyncio.sleep(0.02)
        task.cancel()
        try:
            result = await task
        except asyncio.CancelledError:
            return "cancelled"
        return f"returned {result!r}"

    outcome = asyncio.run(scenario())
    assert outcome == "cancelled", (
        "the caller cancelled; the wrapper must not turn that into the fallback"
    )
