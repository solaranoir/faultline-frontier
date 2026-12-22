"""Grading tests for challenge-pytest-fixtures. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Some tests drive the solution's generators by hand, exactly as pytest does:
next() for setup, next() again for teardown.
"""

import sqlite3

import pytest
import solution
from solution import Station, isolated_registry, station_resources


class FakeBroker:
    def __init__(self, log, fail_close=False):
        self.log = log
        self.fail_close = fail_close
        self.closed = False
        self.on_close = None
        log.append("broker started")

    def close(self):
        if self.on_close:
            self.on_close()
        self.log.append("broker closed")
        self.closed = True
        if self.fail_close:
            raise ConnectionError("broker refused to close")


def is_closed(db):
    try:
        db.execute("SELECT 1")
    except sqlite3.ProgrammingError:
        return True
    return False


@pytest.fixture
def opened(monkeypatch):
    """Records every connection the solution opens."""
    connections = []
    real_connect = sqlite3.connect

    def recording_connect(*args, **kwargs):
        connection = real_connect(*args, **kwargs)
        connections.append(connection)
        return connection

    monkeypatch.setattr(solution.sqlite3, "connect", recording_connect)
    return connections


def test_fx_setup_yields_ready_resources(tmp_path):
    log = []
    gen = station_resources(tmp_path, lambda: FakeBroker(log))
    station = next(gen)
    assert isinstance(station, Station)
    station.db.execute("INSERT INTO observations (station) VALUES ('KX-7')")
    assert station.db.execute("SELECT count(*) FROM observations").fetchone() == (1,)
    assert (tmp_path / "station.db").exists(), "the database lives under tmp_path"
    assert log == ["broker started"] and not station.broker.closed
    with pytest.raises(StopIteration):
        next(gen)


def test_fx_teardown_in_reverse_order(tmp_path):
    log = []
    gen = station_resources(tmp_path, lambda: FakeBroker(log))
    station = next(gen)
    station.broker.on_close = lambda: log.append(
        "db already closed" if is_closed(station.db) else "db open when broker closed"
    )
    with pytest.raises(StopIteration):
        next(gen)
    assert log == ["broker started", "db open when broker closed", "broker closed"], log
    assert is_closed(station.db), "the connection is closed last"


def test_fx_setup_failure_still_closes(tmp_path, opened):
    def broken_broker():
        raise ConnectionError("broker unreachable")

    gen = station_resources(tmp_path, broken_broker)
    with pytest.raises(ConnectionError):
        next(gen)
    assert len(opened) == 1, "the connection was opened before the broker failed"
    assert is_closed(opened[0]), (
        "code after yield never runs when setup fails, so it can't be the only cleanup"
    )


def test_fx_teardown_error_still_closes(tmp_path):
    log = []
    gen = station_resources(tmp_path, lambda: FakeBroker(log, fail_close=True))
    station = next(gen)
    with pytest.raises(ConnectionError):
        next(gen)
    assert station.broker.closed
    assert is_closed(station.db), "one failing cleanup step doesn't skip the next"


def test_fx_close_without_resume(tmp_path):
    log = []
    gen = station_resources(tmp_path, lambda: FakeBroker(log))
    station = next(gen)
    gen.close()  # abandoned without the second next()
    assert station.broker.closed and is_closed(station.db)


def test_fx_registry_restored_in_place():
    registry = {"KX-7": ["first"], "KX-9": []}
    original = registry
    gen = isolated_registry(registry)
    lent = next(gen)
    assert lent is registry, "tests get the shared object itself"
    lent["NEW"] = ["x"]
    lent["KX-7"].append("second")
    del lent["KX-9"]
    with pytest.raises(StopIteration):
        next(gen)
    assert registry is original
    assert registry == {"KX-7": ["first"], "KX-9": []}, registry


SHARED = {"stations": ["KX-7"]}  # long-lived state, like a session-scoped fixture's


@pytest.fixture
def shared():
    yield from isolated_registry(SHARED)


def test_fx_order_independent_first(shared):
    shared["stations"].append("KX-9")
    shared["temporary"] = True
    assert len(shared["stations"]) == 2


def test_fx_order_independent_second(shared):
    assert shared == {"stations": ["KX-7"]}, "the previous test's changes leaked into this one"
