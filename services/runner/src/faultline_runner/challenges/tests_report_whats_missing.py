"""Grading tests for challenge-report-whats-missing. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import asyncio
import time
from unittest.mock import AsyncMock

import pytest
from solution import NoSourcesError, ProviderError, Reading, Report, assemble

NOW = 1_000.0
SOURCES = ["solar", "geomagnetic", "propagation"]


def fresh(value):
    return AsyncMock(return_value=Reading(value, NOW - 1))


def run(providers, expected=SOURCES, **kw):
    options = {"timeout": 0.05, "deadline": 1.0, "max_age": 60, "clock": lambda: NOW} | kw
    return asyncio.run(assemble(expected, providers, **options))


class Hang:
    """A provider that never answers, and records whether it was cancelled."""

    def __init__(self):
        self.cancelled = False

    async def __call__(self):
        try:
            await asyncio.Event().wait()
        except asyncio.CancelledError:
            self.cancelled = True
            raise


def test_rw_complete():
    providers = {name: fresh(i) for i, name in enumerate(SOURCES)}
    report = run(providers)
    assert isinstance(report, Report)
    assert report.data == {"solar": 0, "geomagnetic": 1, "propagation": 2}
    assert list(report.data) == SOURCES, "sources are reported in contract order"
    assert report.missing == {} and report.complete is True
    for mock in providers.values():
        mock.assert_awaited_once_with()


def test_rw_expected_not_configured():
    debug = fresh("noise")
    providers = {"solar": fresh(142), "propagation": fresh(21.4), "debug": debug}
    report = run(providers)
    assert report.data == {"solar": 142, "propagation": 21.4}
    assert report.missing == {"geomagnetic": "not-configured"}
    assert report.complete is False
    debug.assert_not_awaited()


def test_rw_timeout_and_errors():
    hang = Hang()
    providers = {
        "solar": AsyncMock(side_effect=ProviderError("quota")),
        "geomagnetic": hang,
        "propagation": fresh(21.4),
        "aurora": AsyncMock(side_effect=ConnectionError("reset")),
    }
    report = run(providers, expected=["solar", "geomagnetic", "propagation", "aurora"])
    assert report.data == {"propagation": 21.4}
    assert report.missing == {"solar": "error", "geomagnetic": "timeout", "aurora": "error"}
    assert list(report.missing) == ["solar", "geomagnetic", "aurora"]
    assert hang.cancelled


def test_rw_stale_and_invalid():
    providers = {
        "solar": AsyncMock(return_value=Reading(142, NOW - 61)),
        "geomagnetic": AsyncMock(return_value=Reading(3, NOW - 60)),
        "propagation": AsyncMock(return_value={"muf_mhz": 21.4}),
    }
    report = run(providers)
    assert report.data == {"geomagnetic": 3}, "exactly max_age old is still fresh"
    assert report.missing == {"solar": "stale", "propagation": "invalid"}
    ticks = iter([NOW, NOW + 100])
    later = run(
        {"solar": fresh(1), "geomagnetic": fresh(2), "propagation": fresh(3)},
        max_age=50,
        clock=lambda: next(ticks, NOW + 100),
    )
    assert "solar" in later.data and later.missing == {
        "geomagnetic": "stale",
        "propagation": "stale",
    }, "freshness is judged when each reading arrives"


def test_rw_deadline():
    slow1, slow2 = Hang(), Hang()
    providers = {"solar": fresh(142), "geomagnetic": slow1, "propagation": slow2}
    start = time.monotonic()
    report = run(providers, timeout=5.0, deadline=0.05)
    assert time.monotonic() - start < 1.0, "the overall deadline bounds the whole report"
    assert report.data == {"solar": 142}
    assert report.missing == {"geomagnetic": "deadline", "propagation": "deadline"}
    assert slow1.cancelled and slow2.cancelled, "nothing is left running"


def test_rw_bugs_propagate():
    hang = Hang()
    providers = {
        "solar": AsyncMock(side_effect=KeyError("sfi")),
        "geomagnetic": hang,
        "propagation": fresh(21.4),
    }
    start = time.monotonic()
    with pytest.raises((KeyError, ExceptionGroup)) as info:
        run(providers, timeout=5.0, deadline=5.0)
    assert time.monotonic() - start < 1.0, "a bug stops the report at once"
    if isinstance(info.value, ExceptionGroup):
        assert info.group_contains(KeyError)
    assert hang.cancelled
    with pytest.raises((TypeError, ExceptionGroup)):
        run(
            {
                "solar": AsyncMock(side_effect=TypeError("bad")),
                "geomagnetic": fresh(1),
                "propagation": fresh(2),
            }
        )


def test_rw_cancellation():
    hang = Hang()

    async def main():
        task = asyncio.create_task(
            assemble(
                SOURCES,
                {"solar": hang, "geomagnetic": fresh(1), "propagation": fresh(2)},
                timeout=5.0,
                deadline=5.0,
                max_age=60,
                clock=lambda: NOW,
            )
        )
        await asyncio.sleep(0.02)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        assert hang.cancelled, "cancelling the report cancels its calls"

    asyncio.run(main())


def test_rw_all_failed():
    with pytest.raises(NoSourcesError) as info:
        run({"solar": AsyncMock(side_effect=ProviderError("down")), "geomagnetic": Hang()})
    assert info.value.missing == {
        "solar": "error",
        "geomagnetic": "timeout",
        "propagation": "not-configured",
    }
    with pytest.raises(NoSourcesError):
        run({})
    assert run({"solar": fresh(1)}, expected=["solar"]).complete


def test_rw_validation():
    for expected in ([], ["solar", "solar"]):
        with pytest.raises(ValueError):
            run({"solar": fresh(1)}, expected=expected)
    for kw in (
        {"timeout": 0},
        {"timeout": -1},
        {"deadline": 0},
        {"timeout": True},
        {"deadline": "1"},
        {"max_age": -1},
        {"max_age": False},
    ):
        with pytest.raises(ValueError):
            run({"solar": fresh(1)}, expected=["solar"], **kw)
    assert run({"solar": fresh(1)}, expected=["solar"], max_age=1).complete
