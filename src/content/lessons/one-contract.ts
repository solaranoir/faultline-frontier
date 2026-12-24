import { LessonSchema } from "../../schemas/lesson";

/** One Contract, Many Implementations (issue 334): a shared behavioural contract run against every repository through a parametrized fixture, with teardown and a defective fake. */
export const oneContractLesson = LessonSchema.parse({
  id: "lesson-one-contract",
  slug: "one-contract",
  title: "One Contract, Many Implementations: Parametrized Fixtures",
  summary:
    "Write the contract first, then run one suite against every implementation with a parametrized fixture: the in-memory fake and the SQLite adapter. Readable IDs, function scope, reliable teardown, and an edge-case table catch the fake that trims your strings; implementation-specific tests cover the rest.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-one-contract",
  estimatedMinutes: 30,
  learningObjectives: [
    "State a repository's behavioural contract before writing implementations or tests.",
    "Run one contract suite against several implementations with fixture params, request.param and readable IDs.",
    "Give each test a fresh instance with yield-fixture teardown, and explain what a wider fixture scope would share.",
    "Expose a defective fake with edge cases, and keep persistence and transaction tests implementation-specific.",
  ],
  prerequisites: [
    "Leave No Trace: pytest Fixtures and Resource Lifecycle",
    "Terms of the Treaty: Service Contracts and Compatibility",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The replicated store's unit tests run against MemoryRepository because it's fast; production uses SqliteRepository. If the two ever disagree, every fast test is testing the wrong thing. One contract, written down once and run against both, is how the Outpost keeps its fake honest.",
    },
    {
      type: "text",
      content:
        "1. The contract comes first. Before any implementation, write what every repository promises: put(key, value) stores a string under a string key and replaces any earlier value; get(key) returns exactly the string stored last, or None if the key was never stored; keys are independent; empty strings, whitespace, Unicode and punctuation are ordinary data; close() releases resources. Implementations are then judged against the contract, not against each other.",
    },
    {
      type: "code",
      language: "python",
      code: `"""The contract: put(key, value) stores a string under a string key, replacing any
earlier value; get(key) returns exactly the string stored last, or None if the key
was never stored. Keys are independent. Empty strings, Unicode and punctuation are
ordinary values. close() releases resources; a repository is not used after it."""
import sqlite3
from typing import Protocol


class Repository(Protocol):
    def put(self, key: str, value: str) -> None: ...
    def get(self, key: str) -> str | None: ...
    def close(self) -> None: ...


class MemoryRepository:
    def __init__(self) -> None:
        self._rows: dict[str, str] = {}

    def put(self, key: str, value: str) -> None:
        self._rows[key] = value

    def get(self, key: str) -> str | None:
        return self._rows.get(key)

    def close(self) -> None:
        self._rows.clear()


class SqliteRepository:
    def __init__(self, path: str = ":memory:") -> None:
        self._db = sqlite3.connect(path)
        self._db.execute("CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)")

    def put(self, key: str, value: str) -> None:
        with self._db:                                   # commit, or roll back on error
            self._db.execute("INSERT OR REPLACE INTO kv VALUES (?, ?)", (key, value))

    def get(self, key: str) -> str | None:
        row = self._db.execute("SELECT value FROM kv WHERE key = ?", (key,)).fetchone()
        return row[0] if row else None

    def close(self) -> None:
        self._db.close()                                 # \`with self._db\` commits; it doesn't close


class TidyMemoryRepository(MemoryRepository):
    """A fake someone 'improved': it trims values and treats empty as missing."""

    def put(self, key: str, value: str) -> None:
        super().put(key, value.strip())

    def get(self, key: str) -> str | None:
        return super().get(key) or None`,
      explanation:
        "The contract is the module docstring and the Protocol. SqliteRepository gains close(): `with self._db` commits or rolls back a transaction, but it doesn't close the connection. TidyMemoryRepository is the fake someone improved: it trims values and treats empty as missing.",
    },
    {
      type: "text",
      content:
        "2. Parametrized fixtures. A fixture with params runs every test that uses it once per parameter, and request.param holds the current one. ids gives each run a readable name in reports. Yield fixtures put teardown after the yield, and pytest runs it even when the test fails. The default function scope builds a fresh repository for every test: with scope=\"module\", one repository per implementation would be shared by every test in the module, and a test that expects a key to be missing would pass or fail depending on what earlier tests stored.",
    },
    {
      type: "code",
      language: "python",
      code: `import os

import pytest

from repositories import MemoryRepository, SqliteRepository, TidyMemoryRepository

IMPLEMENTATIONS = [MemoryRepository, SqliteRepository]
if os.environ.get("WITH_TIDY_FAKE"):                     # for the demonstration run only
    IMPLEMENTATIONS.append(TidyMemoryRepository)


@pytest.fixture(params=IMPLEMENTATIONS, ids=lambda cls: cls.__name__)
def repository(request):
    repo = request.param()       # a fresh repository for every test (function scope)
    yield repo
    repo.close()                 # teardown runs even when the test fails`,
      explanation:
        "One fixture, every implementation. WITH_TIDY_FAKE adds the defective fake for the demonstration below; the real suite runs MemoryRepository and SqliteRepository.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

TRICKY = ["", "  padded  ", "kp 4.3 — été", "日本", "it's \\"quoted\\"",
          "50% _off_", "'; DROP TABLE kv; --", "line\\nbreak"]


def test_get_returns_what_put_stored(repository):
    repository.put("obs-17", "kp 4.3")
    assert repository.get("obs-17") == "kp 4.3"


def test_missing_key_is_none(repository):
    assert repository.get("nope") is None


def test_put_overwrites(repository):
    repository.put("obs-17", "kp 4.3")
    repository.put("obs-17", "kp 5.0")
    assert repository.get("obs-17") == "kp 5.0"


def test_keys_are_independent(repository):
    repository.put("obs-17", "kp 4.3")
    repository.put("obs-18", "kp 6.1")
    repository.put("obs-17", "kp 5.0")
    assert repository.get("obs-18") == "kp 6.1"


@pytest.mark.parametrize("value", TRICKY, ids=repr)
def test_values_round_trip_exactly(repository, value):
    repository.put("obs", value)
    assert repository.get("obs") == value


@pytest.mark.parametrize("key", TRICKY, ids=repr)
def test_any_string_is_a_key(repository, key):
    repository.put(key, "stored")
    assert repository.get(key) == "stored"
    assert repository.get(key + "x") is None`,
      explanation:
        "Independent keys, overwrites and missing keys, then an edge-case table run through both parameters: empty and padded strings, accented and CJK text, quotes, SQL-looking input, % and _ (wildcards if anyone builds a LIKE query), and a newline. Combined with the fixture's two implementations, that is 40 contract runs from six test functions.",
    },
    {
      type: "text",
      content:
        "3. Catching the fake. Run the suite with the tidy fake added (WITH_TIDY_FAKE=1) and 58 of 60 contract runs pass. Two fail: test_values_round_trip_exactly[TidyMemoryRepository-''] and [TidyMemoryRepository-'  padded  ']. Every test that uses ordinary values passes, which is exactly why the fake survived until the contract named empty strings and whitespace as ordinary data. Add each defect you find as a new contract case, so no implementation can reintroduce it.",
    },
    {
      type: "code",
      language: "python",
      code: `from repositories import SqliteRepository


def test_sqlite_data_survives_a_reconnect(tmp_path):
    path = str(tmp_path / "kv.db")
    first = SqliteRepository(path)
    first.put("obs-17", "kp 4.3")
    first.close()
    second = SqliteRepository(path)
    try:
        assert second.get("obs-17") == "kp 4.3"
    finally:
        second.close()`,
      explanation:
        "Some behaviour belongs to one implementation: SQLite data survives a reconnect to the same file, and the memory fake has no file at all. Persistence, transactions and concurrency get their own tests next to the implementation, with the same explicit close().",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Passing a finite contract suite is evidence that two implementations agree on the cases you wrote, not proof that they are equivalent. Grow the suite from real defects and edge cases, and keep implementation-specific behaviour out of it.",
    },
    {
      type: "text",
      content:
        "20-MINUTE LAB: One Contract, a graded challenge in the Proving Grounds. Write check_contract(factory), which runs nine named checks on fresh repositories, reports the failing ones, and closes every repository even when a check raises. The grader runs it against a dictionary repository, a SQLite repository and a rogues' gallery of fakes that trim, escape, mangle Unicode, share state and raise.",
    },
    {
      type: "text",
      content:
        "4. Debrief. Write the contract before the implementations, then make it executable: a parametrized fixture runs one suite against every implementation, with readable IDs, a fresh instance per test and teardown that always runs. Edge cases expose fakes that are 'mostly right', and implementation-specific behaviour gets its own tests. A passing suite is evidence of agreement on the cases written, so grow it every time an implementation surprises you.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Your unit tests use an in-memory fake of the database repository, and production bugs keep slipping through. What do you do? Write the repository's contract down and turn it into one test suite run against both the fake and the real adapter, using a parametrized fixture with a fresh instance and teardown per test. Include edge cases (empty strings, whitespace, Unicode, special characters, missing keys, overwrites). Whenever the fake and the adapter disagree, the contract decides which is wrong, and the case joins the suite. Follow-up: what doesn't belong in the shared suite? Persistence across reconnects, transaction rollback, concurrency and performance: they're properties of one implementation and get their own tests.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: One contract, every implementation. A fake is only as trustworthy as the suite it shares with the real thing.",
    },
  ],
  simulationId: "sim-one-contract",
  quizId: "quiz-one-contract",
  tags: ["pytest", "fixtures", "contract-testing", "test-doubles", "testing"],
  published: true,
  version: 1,
});
