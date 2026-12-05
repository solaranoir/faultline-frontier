"""Grading tests for challenge-warmup-dedupe. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import threading
import time

import pytest
from solution import IdempotentHandler, KeyReuseError


class Station:
    """Records every observation it actually stores."""

    def __init__(self, fail_times: int = 0, pause: float = 0.0):
        self.rows: list[dict] = []
        self.fail_times = fail_times
        self.pause = pause
        self.lock = threading.Lock()

    def apply(self, body: dict) -> dict:
        if self.pause:
            time.sleep(self.pause)
        with self.lock:
            if self.fail_times > 0:
                self.fail_times -= 1
                raise ConnectionError("database unavailable")
            self.rows.append(dict(body))
            return {"row": len(self.rows), "signal": body["signal"]}


def test_warmup_dedupe_retry_returns_original():
    station = Station()
    handler = IdempotentHandler(station.apply)
    first = handler.handle("obs-1", {"signal": 7})
    retry = handler.handle("obs-1", {"signal": 7})
    assert first == {"row": 1, "signal": 7}
    assert retry == first, "a retry gets the original outcome"
    assert len(station.rows) == 1, "the retry must not store a second row"


def test_warmup_dedupe_independent_keys():
    station = Station()
    handler = IdempotentHandler(station.apply)
    assert handler.handle("obs-1", {"signal": 7}) == {"row": 1, "signal": 7}
    assert handler.handle("obs-2", {"signal": 7}) == {"row": 2, "signal": 7}
    assert len(station.rows) == 2, "different keys are different requests, even with equal bodies"


def test_warmup_dedupe_key_reuse_rejected():
    station = Station()
    handler = IdempotentHandler(station.apply)
    handler.handle("obs-1", {"signal": 7})
    with pytest.raises(KeyReuseError):
        handler.handle("obs-1", {"signal": 9})
    assert len(station.rows) == 1
    assert handler.handle("obs-1", {"signal": 7}) == {"row": 1, "signal": 7}


def test_warmup_dedupe_failure_not_remembered():
    station = Station(fail_times=1)
    handler = IdempotentHandler(station.apply)
    with pytest.raises(ConnectionError):
        handler.handle("obs-1", {"signal": 7})
    assert station.rows == []
    assert handler.handle("obs-1", {"signal": 7}) == {"row": 1, "signal": 7}, (
        "a failed attempt must not block the retry"
    )


def test_warmup_dedupe_concurrent_retries():
    for round_number in range(10):
        station = Station(pause=0.002)
        handler = IdempotentHandler(station.apply)
        barrier = threading.Barrier(8)
        results: list[object] = []

        def client(handler=handler, barrier=barrier, results=results, n=round_number) -> None:
            barrier.wait()
            results.append(handler.handle(f"obs-{n}", {"signal": n}))

        threads = [threading.Thread(target=client) for _ in range(8)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

        assert len(station.rows) == 1, f"{len(station.rows)} rows stored for one key"
        assert results == [{"row": 1, "signal": round_number}] * 8
