"""Grading tests for challenge-close-every-gate. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import asyncio
from contextlib import AsyncExitStack
from unittest.mock import AsyncMock

import pytest
from solution import open_gates, patrol


class Gates:
    """A controlled fake: every open and close is logged; chosen gates fail."""

    def __init__(self, fail_open=(), fail_close=()):
        self.log = []
        self.fail_open, self.fail_close = set(fail_open), set(fail_close)

    def __call__(self, name):
        log, fail_open, fail_close = self.log, self.fail_open, self.fail_close

        class Gate:
            async def __aenter__(self):
                await asyncio.sleep(0)
                if name in fail_open:
                    log.append(f"refused {name}")
                    raise ConnectionError(f"{name} refused")
                log.append(f"open {name}")
                return f"gate:{name}"

            async def __aexit__(self, exc_type, exc, tb):
                await asyncio.sleep(0)
                log.append(f"close {name}")
                if name in fail_close:
                    raise OSError(f"{name} jammed")
                return False

        return Gate()


def audit_into(gates):
    async def audit():
        gates.log.append("audit")

    return audit


def test_cg_reverse_order():
    gates = Gates()

    async def work(opened):
        gates.log.append(f"work {sorted(opened.values())}")
        return "patrolled"

    assert asyncio.run(patrol(["a", "b", "c"], gates, work, audit_into(gates))) == "patrolled"
    assert gates.log == [
        "open a",
        "open b",
        "open c",
        "work ['gate:a', 'gate:b', 'gate:c']",
        "close c",
        "close b",
        "close a",
        "audit",
    ]


def test_cg_failed_acquisition():
    gates = Gates(fail_open={"c"})
    work = AsyncMock()
    with pytest.raises(ConnectionError):
        asyncio.run(patrol(["a", "b", "c", "d"], gates, work, audit_into(gates)))
    assert gates.log == ["open a", "open b", "refused c", "close b", "close a", "audit"], (
        "the gate that failed to open is not closed; the ones before it are, newest first"
    )
    work.assert_not_awaited()


def test_cg_work_failure():
    gates = Gates()
    error = ValueError("bridge out")

    async def work(opened):
        raise error

    with pytest.raises(ValueError) as info:
        asyncio.run(patrol(["a", "b"], gates, work, audit_into(gates)))
    assert info.value is error, "the work's own exception propagates unchanged"
    assert gates.log == ["open a", "open b", "close b", "close a", "audit"]


def test_cg_cancellation():
    gates = Gates()
    started = asyncio.Event

    async def main():
        ready = started()

        async def work(opened):
            ready.set()
            await asyncio.Event().wait()

        task = asyncio.create_task(patrol(["a", "b", "c"], gates, work, audit_into(gates)))
        async with asyncio.timeout(2):
            await ready.wait()
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

    asyncio.run(main())
    assert gates.log[-4:] == ["close c", "close b", "close a", "audit"]


def test_cg_cleanup_failure():
    gates = Gates(fail_close={"b"})

    async def ok(opened):
        return "done"

    with pytest.raises(OSError):
        asyncio.run(patrol(["a", "b", "c"], gates, ok, audit_into(gates)))
    assert gates.log == ["open a", "open b", "open c", "close c", "close b", "close a", "audit"], (
        "a gate that fails to close doesn't stop the others closing"
    )

    gates = Gates(fail_close={"b"})
    error = ValueError("bridge out")

    async def bad(opened):
        raise error

    with pytest.raises(OSError) as info:
        asyncio.run(patrol(["a", "b"], gates, bad, audit_into(gates)))
    assert info.value.__context__ is error, "the work's failure is kept as the context"
    assert gates.log[-2:] == ["close a", "audit"]


def test_cg_ownership_transfer():
    gates = Gates()

    async def main():
        opened, stack = await open_gates(["a", "b"], gates)
        assert isinstance(stack, AsyncExitStack)
        assert opened == {"a": "gate:a", "b": "gate:b"}
        assert gates.log == ["open a", "open b"], "the caller owns the open gates now"
        async with stack:
            gates.log.append("using")
        assert gates.log == ["open a", "open b", "using", "close b", "close a"]

        failing = Gates(fail_open={"c"})
        with pytest.raises(ConnectionError):
            await open_gates(["a", "b", "c"], failing)
        assert failing.log == ["open a", "open b", "refused c", "close b", "close a"]

    asyncio.run(main())


def test_cg_dynamic_and_mocks():
    gates = Gates()
    work = AsyncMock(return_value=7)
    audit = AsyncMock()
    assert asyncio.run(patrol([], gates, work, audit)) == 7
    work.assert_awaited_once_with({})
    audit.assert_awaited_once_with()
    names = [f"g{i}" for i in range(12)]
    work.reset_mock()
    asyncio.run(patrol(names, gates, work, audit))
    work.assert_awaited_once_with({n: f"gate:{n}" for n in names})
    assert [e for e in gates.log if e.startswith("close")] == [
        f"close {n}" for n in reversed(names)
    ]


def test_cg_validation():
    for names in (["a", "a"], ["a", ""], ["a", 3]):
        gates = Gates()
        with pytest.raises(ValueError):
            asyncio.run(patrol(names, gates, AsyncMock(), AsyncMock()))
        with pytest.raises(ValueError):
            asyncio.run(open_gates(names, gates))
        assert gates.log == [], "nothing opens before the names are checked"
