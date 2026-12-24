"""Grading tests for challenge-one-contract. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import sqlite3
from typing import ClassVar

from solution import CHECKS, check_contract


class MemoryRepository:
    created: ClassVar[list] = []

    def __init__(self):
        self._rows = {}
        self.closed = 0
        type(self).created.append(self)

    def put(self, key, value):
        self._rows[key] = value

    def get(self, key):
        return self._rows.get(key)

    def close(self):
        self.closed += 1


class SqliteRepository:
    def __init__(self):
        self._db = sqlite3.connect(":memory:")
        self._db.execute("CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)")

    def put(self, key, value):
        with self._db:
            self._db.execute("INSERT OR REPLACE INTO kv VALUES (?, ?)", (key, value))

    def get(self, key):
        row = self._db.execute("SELECT value FROM kv WHERE key = ?", (key,)).fetchone()
        return row[0] if row else None

    def close(self):
        self._db.close()


def fake(name, **overrides):
    return type(name, (MemoryRepository,), {"created": [], **overrides})


Trimming = fake("Trimming", put=lambda self, k, v: self._rows.__setitem__(k, v.strip()))
EmptyIsMissing = fake("EmptyIsMissing", get=lambda self, k: self._rows.get(k) or None)
FirstWriteWins = fake("FirstWriteWins", put=lambda self, k, v: self._rows.setdefault(k, v))
OneSlot = fake("OneSlot", put=lambda self, k, v: (self._rows.clear(), self._rows.__setitem__(k, v)))
RaisesOnMissing = fake("RaisesOnMissing", get=lambda self, k: self._rows[k])
AsciiOnly = fake(
    "AsciiOnly",
    put=lambda self, k, v: self._rows.__setitem__(
        k.encode("ascii", "ignore").decode(), v.encode("ascii", "ignore").decode()
    ),
)
AsciiKeys = fake(
    "AsciiKeys",
    put=lambda self, k, v: self._rows.__setitem__(k.encode("ascii", "ignore").decode(), v),
)
EmptyForMissing = fake("EmptyForMissing", get=lambda self, k: self._rows.get(k, ""))
Escaping = fake("Escaping", put=lambda self, k, v: self._rows.__setitem__(k, v.replace("'", "''")))
_SHARED = {}


def _shared_init(self):
    MemoryRepository.__init__(self)
    self._rows = _SHARED


Shared = fake("Shared", __init__=_shared_init)


def test_oc_correct_repositories_pass():
    assert check_contract(MemoryRepository) == []
    assert check_contract(SqliteRepository) == []


def test_oc_value_defects():
    assert check_contract(Trimming) == ["whitespace"]
    assert check_contract(EmptyIsMissing) == ["empty_string"]
    assert check_contract(AsciiOnly) == ["unicode"]
    assert check_contract(AsciiKeys) == ["unicode"], "Unicode keys, not only values"
    assert check_contract(Escaping) == ["special_characters"]


def test_oc_key_defects():
    assert check_contract(FirstWriteWins) == ["overwrite", "independent_keys"]
    assert check_contract(OneSlot) == ["independent_keys", "special_characters"]


def test_oc_exceptions_are_failures():
    assert check_contract(RaisesOnMissing) == ["missing_key", "fresh_instance"]
    assert check_contract(EmptyForMissing) == ["missing_key", "fresh_instance"], '"" is not None'


def test_oc_fresh_instances():
    _SHARED.clear()
    assert check_contract(Shared) == ["fresh_instance"]
    Counting = fake("Counting")
    check_contract(Counting)
    assert len(Counting.created) == len(CHECKS) + 1, (
        "one repository per check, two for fresh_instance"
    )


def test_oc_teardown():
    Counting = fake("Counting")
    check_contract(Counting)
    assert [r.closed for r in Counting.created] == [1] * len(Counting.created), (
        "every repository closed once"
    )
    Broken = fake("Broken", get=lambda self, k: 1 / 0)
    check_contract(Broken)
    assert all(r.closed == 1 for r in Broken.created), "closed even when the check raised"


def test_oc_close_failures():
    def bad_close(self):
        self.closed += 1
        raise OSError("disk gone")

    BadClose = fake("BadClose", close=bad_close)
    assert check_contract(BadClose) == CHECKS, "a repository that can't be closed fails every check"
    assert all(r.closed == 1 for r in BadClose.created)
    assert CHECKS == [
        "round_trip",
        "missing_key",
        "overwrite",
        "independent_keys",
        "empty_string",
        "whitespace",
        "unicode",
        "special_characters",
        "fresh_instance",
    ]
