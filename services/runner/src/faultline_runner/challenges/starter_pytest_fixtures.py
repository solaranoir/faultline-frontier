import copy
import sqlite3
from contextlib import ExitStack
from dataclasses import dataclass


@dataclass
class Station:
    db: sqlite3.Connection
    broker: object


def station_resources(tmp_path, broker_factory):
    """The body of a pytest yield fixture: set up, yield a Station, tear down.

    The tests wrap it like this:

        @pytest.fixture
        def station(tmp_path):
            yield from station_resources(tmp_path, FakeBroker)

    Setup, in this order:
    1. Open a SQLite connection to tmp_path / "station.db" and create
       observations(id INTEGER PRIMARY KEY, station TEXT NOT NULL).
    2. Start the broker by calling broker_factory(). It may raise.
    Then yield Station(db, broker).

    Teardown, in reverse order: broker.close(), then db.close().

    The guarantees:
    - If broker_factory() raises, the connection is still closed and the
      error propagates.
    - If broker.close() raises, the connection is still closed and the
      error propagates.
    - Teardown also runs if the generator is closed without being resumed
      (gen.close()).
    """
    raise NotImplementedError
    yield


def isolated_registry(registry: dict):
    """The body of a fixture that lends tests a shared, long-lived dict.

    Yield the same dict object. When the test is done, put it back exactly as
    it was before: same keys, same values, even values that were changed in
    place (such as a list that had items appended), and still the same object.
    """
    raise NotImplementedError
    yield
