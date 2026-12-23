"""Negative controls and an independent model for challenge-out-of-order (issue 330).

Grading is unchanged. These tests check the grader itself: each deliberately
flawed solution, derived from the reference by one edit, must be rejected by
the test that targets its flaw. The reference is also run against a file-backed
database from independent connections and compared with a model that shares no
code with it.
"""

import importlib.util
import json
import random
import sqlite3
import threading

import pytest
from test_harness import REFERENCES, run_harness

from faultline_runner.challenges import CHALLENGES
from faultline_runner.grading import grade

CHALLENGE = CHALLENGES["challenge-out-of-order"]
REFERENCE = (REFERENCES / "out_of_order.py").read_text()

GUARD = '                        "WHERE excluded.version > entities.version",\n'

# Each flaw: (name, text in the reference, replacement, the test that must fail).
FLAWS = [
    ("no_version_guard", GUARD, '                        "",\n', "out_of_order_brief_events"),
    (
        "equal_version_applied",
        GUARD,
        '                        "WHERE excluded.version >= entities.version",\n',
        "out_of_order_equal_versions_and_entities",
    ),
    (
        "stale_not_recorded",
        '                    outcome = "applied" if applied else "stale"\n',
        '                    outcome = "applied" if applied else "stale"\n'
        "                    if not applied:\n"
        '                        db.execute("DELETE FROM processed WHERE message_id = ?", (message_id,))\n',  # noqa: E501
        "out_of_order_duplicate_delivery",
    ),
    (
        "statements_autocommit",  # no transaction: each statement commits on its own
        '            db.execute("BEGIN IMMEDIATE")\n',
        "",
        "out_of_order_failure_before_commit",
    ),
    (
        "deferred_transaction",  # read first, ask for the write lock later
        '            db.execute("BEGIN IMMEDIATE")\n',
        '            db.execute("BEGIN")\n',
        "out_of_order_concurrent_deliveries",
    ),
    (
        "changes_for_stale_events",
        "                    if applied:\n                        db.execute(\n",
        "                    if True:\n                        db.execute(\n",
        "out_of_order_brief_events",
    ),
    (
        "quarantine_keeps_reason_not_body",
        "(message_id, body, reason)",
        "(message_id, reason, reason)",
        "out_of_order_poison_messages",
    ),
    (
        "coerces_string_versions",
        '    version = event.get("version")\n',
        '    version = event.get("version")\n'
        "    if isinstance(version, str) and version.isdigit():\n"
        '        version = event["version"] = int(version)\n',
        "out_of_order_poison_messages",
    ),
    (
        "poison_not_deduplicated",
        "                if seen:\n",
        "                if seen and event is not None:\n",
        "out_of_order_poison_messages",
    ),
]


MEMORY_DEDUPE = [
    (
        "        self.connect = connect\n",
        "        self.connect = connect\n        self.seen = set()\n",
    ),
    (
        "                seen = db.execute(\n"
        '                    "SELECT 1 FROM processed WHERE message_id = ?", (message_id,)\n'
        "                ).fetchone()\n",
        "                seen = message_id in self.seen\n                self.seen.add(message_id)\n",  # noqa: E501
    ),
]


@pytest.mark.xfail(
    strict=True,
    reason="Known grader gap (issue 330): no test redelivers through a new Projection, so a "
    "consumer that records IDs in the table but checks for duplicates in memory is accepted. "
    "Grading was kept unchanged; see docs/design/phase8-330-out-of-order.md.",
)
def test_duplicates_checked_only_in_memory_are_rejected(tmp_path):
    flawed = REFERENCE
    for old, new in MEMORY_DEDUPE:
        assert flawed.count(old) == 1, "the reference changed; update this control"
        flawed = flawed.replace(old, new)
    assert grade(CHALLENGE, run_harness(tmp_path, CHALLENGE, flawed)).verdict == "rejected"


@pytest.mark.parametrize(("name", "old", "new", "catcher"), FLAWS, ids=[f[0] for f in FLAWS])
def test_each_flaw_is_rejected_by_its_test(tmp_path, name, old, new, catcher):
    assert REFERENCE.count(old) == 1, f"{name}: the reference changed; update this control"
    flawed = REFERENCE.replace(old, new)
    graded = grade(CHALLENGE, run_harness(tmp_path, CHALLENGE, flawed))
    outcomes = {t.test_id: t.outcome for t in graded.tests}
    assert graded.verdict == "rejected", name
    assert outcomes[catcher] in {"failed", "error"}, f"{name} should fail {catcher}: {outcomes}"


SCHEMA = """
CREATE TABLE entities (entity TEXT PRIMARY KEY, version INTEGER NOT NULL, status TEXT NOT NULL);
CREATE TABLE processed (message_id TEXT PRIMARY KEY);
CREATE TABLE changes (
    id INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL,
    version INTEGER NOT NULL, status TEXT NOT NULL
);
CREATE TABLE dead_letters (message_id TEXT PRIMARY KEY, body TEXT NOT NULL, reason TEXT NOT NULL);
"""


def load_reference():
    spec = importlib.util.spec_from_file_location(
        "out_of_order_reference", REFERENCES / "out_of_order.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def model(messages):
    """Order-free expectations: what any correct consumer must end with."""
    first_body = {}
    for m in messages:
        first_body.setdefault(m["message_id"], m["body"])  # IDs are never reused here
    newest, quarantined = {}, set()
    for message_id, body in first_body.items():
        try:
            event = json.loads(body)
            valid = type(event.get("version")) is int and isinstance(event.get("status"), str)
        except (ValueError, AttributeError):
            valid = False
        if not valid:
            quarantined.add(message_id)
            continue
        best = newest.get(event["entity"])
        if best is None or event["version"] > best[0]:
            newest[event["entity"]] = (event["version"], event["status"])
    return set(first_body), quarantined, newest


def deliver_concurrently(consumer, deliveries, workers):
    """Run handle() from several threads at once; collect every outcome and exception."""
    outcomes, errors, lock = [], [], threading.Lock()
    barrier = threading.Barrier(workers)

    def worker(chunk):
        barrier.wait()
        for m in chunk:
            try:
                result = consumer.handle(m)
            except Exception as exc:  # collected and asserted by the caller
                result = exc
            with lock:
                (errors if isinstance(result, Exception) else outcomes).append(result)

    threads = [
        threading.Thread(target=worker, args=(deliveries[i::workers],)) for i in range(workers)
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    return outcomes, errors


def test_reference_matches_a_model_under_file_backed_concurrency(tmp_path):
    reference = load_reference()
    for seed in range(12):
        rng = random.Random(33000 + seed)  # noqa: S311 (test data)
        path = tmp_path / f"seed{seed}.db"
        setup = sqlite3.connect(path)
        setup.executescript(SCHEMA)
        setup.close()
        messages = []
        for n in range(rng.randint(10, 30)):
            if rng.random() < 0.1:
                body = rng.choice(["{nope", "[]", json.dumps({"entity": "A", "version": "2"})])
            else:  # versions per entity are unique: equal versions are tested elsewhere
                body = json.dumps({"entity": rng.choice("AB"), "version": n + 1, "status": f"s{n}"})
            messages.append({"message_id": f"m{n}", "body": body})
        deliveries = messages + rng.choices(messages, k=len(messages) // 2)
        rng.shuffle(deliveries)

        def connect(path=path):  # every call opens an independent connection
            return sqlite3.connect(path, isolation_level=None, timeout=10, check_same_thread=False)

        consumer = reference.Projection(connect)
        outcomes, errors = deliver_concurrently(consumer, deliveries, workers=4)

        ids, quarantined, newest = model(deliveries)
        db = sqlite3.connect(path)
        try:
            assert errors == [], f"seed {seed}: {errors[:1]!r}"
            assert len(outcomes) == len(deliveries), f"seed {seed}"
            assert outcomes.count("duplicate") == len(deliveries) - len(ids), f"seed {seed}"
            assert outcomes.count("quarantined") == len(quarantined), f"seed {seed}"
            assert {r for (r,) in db.execute("SELECT message_id FROM processed")} == ids
            assert {r for (r,) in db.execute("SELECT message_id FROM dead_letters")} == quarantined
            assert consumer.state() == {
                e: {"version": v, "status": s} for e, (v, s) in newest.items()
            }, f"seed {seed}"
            changes = db.execute("SELECT entity, version FROM changes ORDER BY id").fetchall()
            for entity in newest:
                versions = [v for e, v in changes if e == entity]
                assert versions == sorted(versions), f"seed {seed}: {entity} went backwards"
            assert outcomes.count("applied") == len(changes), f"seed {seed}"
        finally:
            db.close()
