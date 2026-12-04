"""Grading tests for challenge-snapshot-smuggler. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import random
import threading
import time

from solution import Projection


class Store:
    """A key-value store with a conditional write, like UPDATE ... WHERE version = ?."""

    def __init__(self, delay: float = 0.0):
        self.rows: dict[str, dict] = {}
        self.lock = threading.Lock()
        self.delay = delay
        self.writes = 0
        self.conflicts = 0
        self.before_next_write = None  # another writer, injected by a test

    def get(self, entity_id):
        with self.lock:
            row = self.rows.get(entity_id)
            row = None if row is None else dict(row)
        if self.delay:
            time.sleep(self.delay)  # widens any gap between a read and a write
        return row

    def put_if_version(self, entity_id, expected_version, record):
        hook, self.before_next_write = self.before_next_write, None
        if hook:
            hook(self, entity_id)
        record = dict(record)
        assert isinstance(record.get("version"), int), f"record needs an int version: {record}"
        assert ("balance" in record) != bool(record.get("deleted")), f"bad record: {record}"
        with self.lock:
            current = self.rows.get(entity_id)
            if (None if current is None else current["version"]) != expected_version:
                self.conflicts += 1
                return False
            self.rows[entity_id] = record
            self.writes += 1
            return True

    def items(self):
        with self.lock:
            return [(k, dict(v)) for k, v in self.rows.items()]


def upsert(entity_id, version, balance):
    return {"id": entity_id, "version": version, "balance": balance}


def delete(entity_id, version):
    return {"id": entity_id, "version": version, "op": "delete"}


def expected_state(snapshot, events):
    """The reference model: the newest version of each entity wins."""
    newest: dict[str, dict] = {}
    for entity_id, row in snapshot.items():
        newest[entity_id] = {"id": entity_id, **row}
    for event in events:
        current = newest.get(event["id"])
        if current is None or event["version"] > current["version"]:
            newest[event["id"]] = event
    return {
        k: {"version": e["version"], "balance": e["balance"]}
        for k, e in newest.items()
        if e.get("op") != "delete"
    }


SNAPSHOT = {"A": {"version": 4, "balance": 100}, "B": {"version": 2, "balance": 50}}
BRIEF = [upsert("A", 5, 120), upsert("A", 4, 100), upsert("B", 3, 75), upsert("A", 5, 120)]


def test_snapshot_smuggler_brief_events():
    projection = Projection(Store())
    assert projection.load_snapshot(SNAPSHOT) == {"A": "applied", "B": "applied"}
    outcomes = [projection.apply_event(e) for e in BRIEF]
    assert outcomes == ["applied", "stale", "applied", "stale"], outcomes
    assert projection.state() == {
        "A": {"version": 5, "balance": 120},
        "B": {"version": 3, "balance": 75},
    }


def test_snapshot_smuggler_stream_before_snapshot():
    store = Store()
    projection = Projection(store)
    # The stream starts before the snapshot finishes: A changed while it was being read.
    assert projection.apply_event(upsert("A", 6, 140)) == "applied"
    assert projection.apply_event(upsert("B", 2, 50)) == "applied"  # exactly at the boundary
    outcomes = projection.load_snapshot(
        {
            "A": {"version": 5, "balance": 120},
            "B": {"version": 2, "balance": 50},
            "C": {"version": 1, "balance": 10},
        }
    )
    assert outcomes == {"A": "stale", "B": "stale", "C": "applied"}, outcomes
    assert projection.state() == {
        "A": {"version": 6, "balance": 140},
        "B": {"version": 2, "balance": 50},
        "C": {"version": 1, "balance": 10},
    }
    assert store.writes == 3, "a stale snapshot row must not be written"


def test_snapshot_smuggler_deletes():
    projection = Projection(Store())
    projection.load_snapshot(SNAPSHOT)
    assert projection.apply_event(delete("A", 7)) == "applied"
    assert "A" not in projection.state()
    assert projection.apply_event(upsert("A", 6, 130)) == "stale", (
        "an older upsert must not resurrect A"
    )
    assert projection.apply_event(delete("B", 1)) == "stale", "an older delete is stale too"
    assert projection.apply_event(delete("Z", 3)) == "applied", "a delete may arrive first"
    assert projection.apply_event(upsert("Z", 2, 5)) == "stale"
    assert projection.apply_event(upsert("A", 8, 10)) == "applied", "a newer upsert recreates A"
    assert projection.state() == {
        "A": {"version": 8, "balance": 10},
        "B": {"version": 2, "balance": 50},
    }


def test_snapshot_smuggler_shuffled_delivery():
    history = [upsert(e, v, v * 10) for e in "ABC" for v in range(1, 9)]
    history += [delete("B", 9), upsert("C", 10, 0), delete("C", 9)]
    snapshot = {"A": {"version": 3, "balance": 30}, "C": {"version": 5, "balance": 50}}
    expected = expected_state(snapshot, history)
    for seed in range(12):
        rng = random.Random(seed)  # noqa: S311 (test data)
        deliveries = history + rng.sample(history, 8)  # some redelivered
        rng.shuffle(deliveries)
        cut = rng.randrange(len(deliveries) + 1)  # the snapshot lands somewhere in the stream
        projection = Projection(Store())
        for event in deliveries[:cut]:
            projection.apply_event(event)
        projection.load_snapshot(snapshot)
        for event in deliveries[cut:]:
            projection.apply_event(event)
        assert projection.state() == expected, f"seed {seed}, snapshot after {cut} events"


def test_snapshot_smuggler_conflict_retry():
    # Another writer stores a newer version between our read and our write.
    store = Store()
    store.rows["A"] = {"version": 4, "balance": 100}
    store.before_next_write = lambda s, k: s.rows.__setitem__(k, {"version": 6, "balance": 160})
    assert Projection(store).apply_event(upsert("A", 5, 120)) == "stale", (
        "after a conflict, read again: version 6 is now stored"
    )
    assert store.rows["A"] == {"version": 6, "balance": 160}

    # Another writer stores an older version: after re-reading, ours still wins.
    store = Store()
    store.rows["A"] = {"version": 4, "balance": 100}
    store.before_next_write = lambda s, k: s.rows.__setitem__(k, {"version": 5, "balance": 110})
    assert Projection(store).apply_event(upsert("A", 7, 170)) == "applied", (
        "a failed conditional write is not a stale event: retry"
    )
    assert store.rows["A"] == {"version": 7, "balance": 170}
    assert store.conflicts == 1


def test_snapshot_smuggler_concurrent_updates():
    store = Store(delay=0.0005)
    projection = Projection(store)
    history = [upsert(e, v, v * 10 + i) for i, e in enumerate("ABCD") for v in range(1, 26)]
    history += [delete("B", 26), delete("D", 20)]
    snapshot = {e: {"version": 12, "balance": 120} for e in "ABCD"}
    rng = random.Random(2026)  # noqa: S311 (test data)
    deliveries = history + rng.sample(history, 20)
    rng.shuffle(deliveries)
    chunks = [deliveries[i::6] for i in range(6)]
    errors: list = []
    applied = []
    lock = threading.Lock()
    barrier = threading.Barrier(7)

    def stream(chunk):
        barrier.wait()
        for event in chunk:
            try:
                result = projection.apply_event(event)
            except Exception as exc:  # report, do not hide
                result = exc
            with lock:
                (errors if isinstance(result, Exception) else applied).append(result)

    def snapshot_loader():
        barrier.wait()
        try:
            outcomes = projection.load_snapshot(snapshot)
        except Exception as exc:  # report, do not hide
            errors.append(exc)
            return
        with lock:
            applied.extend(outcomes.values())

    threads = [threading.Thread(target=stream, args=(c,)) for c in chunks]
    threads.append(threading.Thread(target=snapshot_loader))
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    assert not errors, f"raised: {errors[0]!r}"
    assert projection.state() == expected_state(snapshot, history)
    assert applied.count("applied") == store.writes, (
        "every 'applied' must correspond to a write that actually happened"
    )
