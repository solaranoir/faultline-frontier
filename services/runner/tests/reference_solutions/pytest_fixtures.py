import copy
import sqlite3
from contextlib import ExitStack
from dataclasses import dataclass


@dataclass
class Station:
    db: sqlite3.Connection
    broker: object


def station_resources(tmp_path, broker_factory):
    with ExitStack() as stack:  # closes whatever was opened, newest first
        db = sqlite3.connect(tmp_path / "station.db")
        stack.callback(db.close)
        db.execute(
            "CREATE TABLE IF NOT EXISTS observations "
            "(id INTEGER PRIMARY KEY, station TEXT NOT NULL)"
        )
        broker = broker_factory()
        stack.callback(broker.close)
        yield Station(db, broker)


def isolated_registry(registry: dict):
    saved = copy.deepcopy(registry)
    try:
        yield registry
    finally:
        registry.clear()
        registry.update(saved)
