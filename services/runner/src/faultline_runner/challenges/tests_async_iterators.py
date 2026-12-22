"""Grading tests for challenge-async-iterators. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.

FakeStation serves records {"id": 0} ... {"id": count - 1} in pages of three.
- fail_pages: global page-request numbers (1-based) whose next_page() raises
  ConnectionError.
- resend: on every connect() after the first, start this many records
  before the requested position, as a real feed may after reconnecting.
Every wait is bounded, so a broken solution fails instead of hanging.
"""

import asyncio

import pytest
from solution import follow, readings, take


class FakeConnection:
    def __init__(self, station, start):
        self.station = station
        self.position = start
        self.closed = False

    async def next_page(self):
        assert not self.closed, "next_page() after close()"
        await asyncio.sleep(0)
        self.station.pages += 1
        if self.station.pages in self.station.fail_pages:
            raise ConnectionError(f"feed dropped on page {self.station.pages}")
        page = [{"id": n} for n in range(self.position, min(self.position + 3, self.station.count))]
        self.position += len(page)
        return page

    def close(self):
        if not self.closed:
            self.closed = True
            self.station.open -= 1


class FakeStation:
    def __init__(self, count, *, fail_pages=(), resend=0):
        self.count = count
        self.fail_pages = set(fail_pages)
        self.resend = resend
        self.pages = 0
        self.open = 0
        self.connects = []

    async def connect(self, start):
        await asyncio.sleep(0)
        if self.connects:
            start = max(0, start - self.resend)
        self.connects.append(start)
        self.open += 1
        return FakeConnection(self, start)


def ids(records):
    return [r["id"] for r in records]


def run(coro):
    return asyncio.run(asyncio.wait_for(coro, 2.0))


async def collect(stream):
    return [record async for record in stream]


def test_stream_yields_in_order():
    station = FakeStation(7)
    assert ids(run(collect(readings(station)))) == list(range(7))
    assert station.open == 0, "the connection must be closed when the stream ends"
    station = FakeStation(7)
    assert ids(run(collect(readings(station, 4)))) == [4, 5, 6]


def test_stream_is_pull_based():
    async def scenario():
        station = FakeStation(9)
        stream = readings(station)
        first = await anext(stream)
        pages_after_first = station.pages
        await stream.aclose()
        return first, pages_after_first, station

    first, pages, station = run(scenario())
    assert first == {"id": 0}
    assert pages == 1, "fetch the next page only when the consumer asks for more"
    assert station.open == 0


def test_stream_partial_delivery_then_failure():
    async def scenario():
        station = FakeStation(9, fail_pages={2})
        seen = []
        with pytest.raises(ConnectionError):
            async for record in readings(station):
                seen.append(record)
        return seen, station

    seen, station = run(scenario())
    assert ids(seen) == [0, 1, 2], "the consumer keeps what arrived before the failure"
    assert station.open == 0, "close the connection when the stream fails"


def test_take_closes_early():
    async def scenario():
        station = FakeStation(9)
        stream = readings(station)  # held here, so only take() can close it
        taken = await take(stream, 2)
        open_on_return = station.open  # checked before the loop's own cleanup
        await stream.aclose()
        return taken, open_on_return, station

    taken, open_on_return, station = run(scenario())
    assert ids(taken) == [0, 1]
    assert open_on_return == 0, "take() must close the stream before returning"
    assert station.pages == 1


def test_follow_resumes_from_checkpoint():
    async def scenario():
        station = FakeStation(8, fail_pages={2, 4}, resend=2)
        return await collect(follow(station, reconnects=2)), station

    records, station = run(scenario())
    assert ids(records) == list(range(8)), "every record exactly once, in order"
    assert len(station.connects) == 3, "one connection plus two reconnections"
    assert station.open == 0


def test_follow_gives_up_after_reconnects():
    async def scenario():
        station = FakeStation(20, fail_pages={2, 3, 4, 5})
        seen = []
        with pytest.raises(ConnectionError):
            async for record in follow(station, reconnects=2):
                seen.append(record)
        return seen, station

    seen, station = run(scenario())
    assert ids(seen) == [0, 1, 2]
    assert len(station.connects) == 3, "one connection plus two reconnections"
    assert station.connects[1:] == [3, 3], "reconnect from the checkpoint"
    assert station.open == 0
