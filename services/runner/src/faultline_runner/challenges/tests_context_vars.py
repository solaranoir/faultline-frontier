"""Grading tests for challenge-context-vars. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import asyncio

import pytest
from solution import consume_one, enqueue, handle_request, outgoing_headers, request_id


class Log:
    """A logger that stamps each line with the current request ID, as a real one would."""

    def __init__(self) -> None:
        self.lines: list[tuple[str | None, str]] = []

    def __call__(self, event: str) -> None:
        self.lines.append((request_id.get(), event))


def test_context_vars_logs_carry_request_id():
    log = Log()

    async def handler():
        log("claim filed")
        await asyncio.sleep(0)
        log("receipt sent")
        return "ok"

    result = asyncio.run(handle_request({"X-Request-ID": "req-7"}, handler))
    assert result == "ok", "handle_request should return the handler's result"
    assert log.lines == [("req-7", "claim filed"), ("req-7", "receipt sent")], (
        f"log lines should carry the request's X-Request-ID; they carried {log.lines}"
    )


def test_context_vars_generates_id_when_missing():
    log = Log()

    async def handler():
        log("first")
        await asyncio.sleep(0)
        log("second")

    async def scenario():
        await handle_request({}, handler)
        await handle_request({}, handler)

    asyncio.run(scenario())
    ids = [line[0] for line in log.lines]
    assert all(isinstance(i, str) and i for i in ids), (
        f"a request without X-Request-ID still needs an ID; the logs saw {ids}"
    )
    assert ids[0] == ids[1], "one request should keep one ID throughout"
    assert ids[2] == ids[3] and ids[0] != ids[2], "each request should get its own new ID"


def test_context_vars_concurrent_requests_isolated():
    log = Log()

    def handler_for(n: int):
        async def handler():
            for step in range(3):
                log(f"{n}:{step}")
                await asyncio.sleep(0.001 * ((n * 7 + step) % 5))
            return n

        return handler

    async def scenario():
        return await asyncio.gather(
            *(handle_request({"X-Request-ID": f"req-{n}"}, handler_for(n)) for n in range(20))
        )

    assert asyncio.run(scenario()) == list(range(20))
    crossed = [(rid, event) for rid, event in log.lines if rid != f"req-{event.split(':')[0]}"]
    assert not crossed, (
        f"{len(crossed)} of 60 log lines from 20 concurrent requests carried another "
        f"request's ID, for example {crossed[0]}. A shared global can't hold a "
        "per-request value: each task needs its own."
    )


def test_context_vars_reset_after_request():
    async def fails():
        raise ValueError("bad claim")

    async def scenario():
        await handle_request({"X-Request-ID": "req-1"}, _noop)
        after_success = request_id.get()
        with pytest.raises(ValueError, match="bad claim"):
            await handle_request({"X-Request-ID": "req-2"}, fails)
        after_failure = request_id.get()
        # A request inside one that already has an ID, in the same task: the
        # outer ID must come back, not the default.
        token = request_id.set("outer")
        try:
            await handle_request({"X-Request-ID": "req-3"}, _noop)
            after_nested = request_id.get()
        finally:
            request_id.reset(token)
        return after_success, after_failure, after_nested

    after_success, after_failure, after_nested = asyncio.run(scenario())
    assert after_success is None, (
        f"after a request ends, request_id should be back to None, not {after_success!r}: "
        "the next thing logged would be blamed on a finished request"
    )
    assert after_failure is None, (
        f"after a request fails, request_id should be back to None, not {after_failure!r}"
    )
    assert after_nested == "outer", (
        f"a request run while request_id was 'outer' left it at {after_nested!r}. "
        "Afterwards it must be back to what it was before, not the default: keep the "
        "token from set() and reset(token) in finally."
    )


async def _noop():
    return None


def test_context_vars_outgoing_headers():
    seen = {}

    async def handler():
        seen["inside"] = outgoing_headers()

    asyncio.run(handle_request({"X-Request-ID": "req-9"}, handler))
    assert seen["inside"] == {"X-Request-ID": "req-9"}, (
        f"a call to another service should carry X-Request-ID: req-9, got {seen['inside']}. "
        "Context doesn't cross the network on its own."
    )
    assert outgoing_headers() == {}, "outside a request there is no ID to send"


def test_context_vars_queue_hop():
    log = Log()
    processed = []

    async def process(payload):
        log(f"processing {payload}")
        await asyncio.sleep(0)
        processed.append(payload)

    async def scenario():
        queue: asyncio.Queue = asyncio.Queue()
        # The worker starts before any request, as a real one would at startup.
        worker = asyncio.create_task(_drain(queue, process, 3))
        await asyncio.sleep(0)
        for n in range(3):

            async def handler(n=n):
                enqueue(queue, {"plot": n})

            await handle_request({"X-Request-ID": f"req-{n}"}, handler)
        await asyncio.wait_for(worker, 5)
        return worker.result()

    after = asyncio.run(scenario())
    assert processed == [{"plot": 0}, {"plot": 1}, {"plot": 2}], (
        f"the worker should receive each payload unchanged; it received {processed}"
    )
    assert log.lines == [(f"req-{n}", f"processing {{'plot': {n}}}") for n in range(3)], (
        "work done after a queue hop should be logged under the request that enqueued it; "
        f"the worker logged {log.lines}. Context doesn't travel through a queue: "
        "carry the ID in the message."
    )
    assert after is None, "the worker's own context should be back to None afterwards"


async def _drain(queue, process, count):
    for _ in range(count):
        await consume_one(queue, process)
    return request_id.get()
