"""Grading tests for challenge-stale-marshal. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import threading
import time

from solution import FencedStateStore


def test_fenced_store_initial_write():
    store = FencedStateStore()
    assert store.write("record", "A-value", 7) is True
    assert store.read("record") == ("A-value", 7)


def test_fenced_store_reject_stale():
    store = FencedStateStore()
    assert store.write("record", "B-value", 8) is True
    assert store.write("record", "A-value", 7) is False, "token 7 is older than stored token 8"
    assert store.read("record") == ("B-value", 8), "a rejected write must not change the record"


def test_fenced_store_equal_token():
    store = FencedStateStore()
    assert store.write("record", "first", 8) is True
    assert store.write("record", "second", 8) is True, "equal tokens are allowed in this exercise"
    assert store.read("record") == ("second", 8)


def test_fenced_store_independent_keys():
    store = FencedStateStore()
    assert store.write("a", "a-value", 10) is True
    assert store.write("b", "b-value", 1) is True, "keys track tokens independently"
    assert store.read("a") == ("a-value", 10)
    assert store.read("b") == ("b-value", 1)


class _YieldingDict(dict):
    """Pauses briefly on reads, widening the gap between check and write.

    An unsynchronized check-then-write lets another thread slip into that gap;
    a correctly locked store serializes it and is unaffected.
    """

    def _pause(self) -> None:
        time.sleep(0.0002)

    def get(self, *args):
        value = super().get(*args)
        self._pause()
        return value

    def __getitem__(self, key):
        value = super().__getitem__(key)
        self._pause()
        return value

    def __contains__(self, key):
        found = super().__contains__(key)
        self._pause()
        return found


def test_fenced_store_concurrent_writes():
    for round_number in range(30):
        store = FencedStateStore()
        if isinstance(getattr(store, "_records", None), dict):
            store._records = _YieldingDict(store._records)

        key = f"record-{round_number}"
        barrier = threading.Barrier(8)

        def writer(token: int, store=store, key=key, barrier=barrier) -> None:
            barrier.wait()
            for _ in range(4):
                store.write(key, f"value-{token}", token)

        threads = [threading.Thread(target=writer, args=(7 + (i % 2),)) for i in range(8)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

        assert store.read(key) == ("value-8", 8), "a stale token 7 write won a race"


def test_fenced_store_missing_key():
    assert FencedStateStore().read("unknown") is None
