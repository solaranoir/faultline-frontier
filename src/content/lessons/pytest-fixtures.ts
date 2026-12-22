import { LessonSchema } from "../../schemas/lesson";

/** Issue 329: the fixtures section of Atomicity Has Boundaries, corrected and expanded into its own lesson. */
export const pytestFixturesLesson = LessonSchema.parse({
  id: "lesson-pytest-fixtures",
  slug: "pytest-fixtures",
  title: "Leave No Trace: Advanced pytest Fixtures and Resource Lifecycle",
  summary:
    "The Last Outpost's test suite passes test by test and fails as a whole, and a broken setup leaves database files locked behind it. Learn exactly when fixture teardown runs and when it doesn't, order setup and teardown through dependencies, pick scopes without sharing mutable state, and use temporary resources that clean up after themselves.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-pytest-fixtures",
  estimatedMinutes: 30,
  learningObjectives: [
    "Explain the lifecycle of a yield fixture: setup, the test, teardown, and the order pytest uses for dependent fixtures",
    "State precisely when teardown runs and when it doesn't, including a setup that fails before yield",
    "Make cleanup robust with ExitStack or request.addfinalizer, so every resource that was opened is closed",
    "Choose fixture scopes, recognize order-dependent failures caused by shared mutable state, and fix them with a resetting function-scoped fixture",
    "Use tmp_path, tmp_path_factory and monkeypatch for temporary resources that never leak between tests",
  ],
  prerequisites: [
    "The Gatekeeper: Reusable Attribute Validation with Python Descriptors",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Last Outpost's continuous integration has a new habit. Every test passes when run on its own, but the full suite fails about one run in three, and never the same test twice. Worse, when the fake broker fails to start, the next job finds the test database still locked. The suite's fixtures were written with one comforting belief: \"pytest always runs the teardown.\" It mostly does. This lesson is about the exceptions, and about state that outlives the test that changed it.",
    },
    {
      type: "text",
      content:
        "1. The lifecycle of a yield fixture. In a fixture written as a generator, everything before yield is setup, the yielded value is what the test receives, and everything after yield is teardown. When a fixture requests another fixture, the one it depends on is set up first. Teardown runs in reverse: the fixture set up last is torn down first, so nothing is closed while something that depends on it is still using it.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3

import pytest


@pytest.fixture
def db(tmp_path):
    print("open database")
    connection = sqlite3.connect(tmp_path / "station.db")
    connection.execute("CREATE TABLE observations (id INTEGER PRIMARY KEY, station TEXT)")
    yield connection                         # the test runs here
    print("close database")
    connection.close()


@pytest.fixture
def broker(db):                              # depends on db, so db is set up first
    print("start broker")
    messages = []
    yield messages
    print("stop broker")                     # torn down before db: reverse order


def test_records_and_announces(db, broker):
    print("test body")
    db.execute("INSERT INTO observations (station) VALUES ('KX-7')")
    broker.append("ObservationReceived")
    assert db.execute("SELECT count(*) FROM observations").fetchone() == (1,)`,
      explanation:
        "Executable with pytest -s, which shows print output. It prints open database, start broker, test body, then stop broker and close database. broker depends on db, so db opens first and closes last.",
    },
    {
      type: "text",
      content:
        "2. What \"always\" really means. The original version of this lesson said pytest runs the teardown even when the test fails. That's true, but too broad. Teardown after yield runs when the fixture's setup reached the yield, whether the test passed, failed, raised an error or skipped itself, and even when another fixture's teardown raised. It does not run when the fixture's own setup raises before reaching yield: the generator never got there, so there's nothing to resume. Anything that setup had already opened stays open. Nor does any cleanup run if the process is killed outright, for example by a CI timeout or os._exit(). The fix for the first case is to register each cleanup the moment its resource exists. contextlib.ExitStack does this in a fixture: callbacks run in reverse order, all of them run even if one raises, and they also run when the generator is closed. request.addfinalizer() is pytest's own way to do the same.",
    },
    {
      type: "code",
      language: "python",
      code: `from contextlib import ExitStack

log = []


class Resource:
    def __init__(self, name, fail=False):
        if fail:
            raise ConnectionError(f"{name} would not start")
        self.name = name
        log.append(f"open {name}")

    def close(self):
        log.append(f"close {self.name}")


def naive_fixture():
    db = Resource("database")
    broker = Resource("broker", fail=True)   # setup fails after the database opened
    yield db, broker
    broker.close()                           # code after yield: never reached
    db.close()


def robust_fixture():
    with ExitStack() as stack:               # each cleanup is registered as soon as it's needed
        db = Resource("database")
        stack.callback(db.close)
        broker = Resource("broker", fail=True)
        stack.callback(broker.close)
        yield db, broker


for fixture in (naive_fixture, robust_fixture):
    log.clear()
    try:
        next(fixture())                      # what pytest does to run a fixture's setup
    except ConnectionError as error:
        print(f"{fixture.__name__}: {error}; log = {log}")
# naive_fixture: broker would not start; log = ['open database']
# robust_fixture: broker would not start; log = ['open database', 'close database']`,
      explanation:
        "Executable. next(fixture()) is exactly how pytest runs a generator fixture's setup. In the naive version the broker fails after the database opened, and the close calls after yield never run. The ExitStack version closes the database on the way out, then lets the error propagate so pytest reports it.",
    },
    {
      type: "text",
      content:
        "3. Scope. A fixture's scope says how long its value lives: function (the default, one per test), class, module, package or session (one for the whole run). Wider scopes are for things that are expensive to build and safe to share: a started container, a compiled schema, a read-only dataset. A fixture can only request fixtures of the same or a wider scope; asking a session fixture to use a function fixture is a ScopeMismatch error. The danger of a wide scope is not the cost, it's the sharing: every test receives the same object.",
    },
    {
      type: "text",
      content:
        "4. Shared mutable state and order-dependent failures. When a session-scoped fixture returns a mutable object, a test that changes it changes it for every test after it. Each test passes alone, the suite fails, and whether it fails depends on the order, which is exactly the one-run-in-three symptom. Running one test on its own and then the whole file is the fastest way to confirm it. Plugins that shuffle test order, such as pytest-randomly, find these bugs before CI does.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest


@pytest.fixture(scope="session")
def station_registry():
    return {"stations": ["KX-7"]}            # created once, shared by every test in the run


def test_register_new_station(station_registry):
    station_registry["stations"].append("QN-2")
    assert "QN-2" in station_registry["stations"]


def test_registry_starts_with_one_station(station_registry):
    assert station_registry["stations"] == ["KX-7"]`,
      explanation:
        "Executable with pytest. test_registry_starts_with_one_station passes when run alone, and fails in the full file because test_register_new_station ran first and appended to the shared list.",
    },
    {
      type: "text",
      content:
        "5. Keep the expensive object, reset the state. You don't have to give up the session fixture. Wrap it in a function-scoped fixture that saves a deep copy of its contents before each test and restores them afterwards, in place, so everything still holding a reference sees the reset. A shallow copy isn't enough: the list inside the dict would still be shared. Better still, when you can, make shared fixtures immutable (a tuple, a frozen dataclass), so there's nothing to reset.",
    },
    {
      type: "code",
      language: "python",
      code: `import copy

import pytest


@pytest.fixture(scope="session")
def station_registry():
    return {"stations": ["KX-7"]}            # expensive to build, so built once


@pytest.fixture
def registry(station_registry):              # function scope: wraps every test
    saved = copy.deepcopy(station_registry)
    yield station_registry
    station_registry.clear()                 # put the shared object back exactly as it was
    station_registry.update(saved)


def test_register_new_station(registry):
    registry["stations"].append("QN-2")
    assert "QN-2" in registry["stations"]


def test_registry_starts_with_one_station(registry):
    assert registry["stations"] == ["KX-7"]`,
      explanation:
        "Executable with pytest. Both tests pass in either order. clear() and update() restore the same dict object rather than binding a new one, which matters when other fixtures or modules hold a reference to it.",
    },
    {
      type: "text",
      content:
        "6. Temporary resources that clean themselves up. tmp_path gives each test a fresh directory, so files and SQLite databases never collide between tests. It is function-scoped, so a session fixture uses tmp_path_factory.mktemp() instead. A useful pattern for databases: build the schema once at session scope as a template, and give each test its own copy. monkeypatch sets environment variables, attributes and dictionary entries and undoes every change after the test, pass or fail, which is what makes it safer than editing os.environ by hand.",
    },
    {
      type: "code",
      language: "python",
      code: `import os
import sqlite3

import pytest

SCHEMA = "CREATE TABLE observations (id INTEGER PRIMARY KEY, station TEXT NOT NULL)"


@pytest.fixture(scope="session")
def template_db(tmp_path_factory):
    """Build the schema once per run; tmp_path is per test, so session scope uses the factory."""
    path = tmp_path_factory.mktemp("template") / "template.db"
    setup = sqlite3.connect(path)
    setup.execute(SCHEMA)
    setup.close()
    return path


@pytest.fixture
def db(template_db, tmp_path):
    """Each test gets its own copy: the shared template is never written to."""
    copy_path = tmp_path / "station.db"
    copy_path.write_bytes(template_db.read_bytes())
    connection = sqlite3.connect(copy_path)
    yield connection
    connection.close()


def test_writes_stay_in_this_test(db):
    db.execute("INSERT INTO observations (station) VALUES ('KX-7')")
    assert db.execute("SELECT count(*) FROM observations").fetchone() == (1,)


def test_starts_empty(db):
    assert db.execute("SELECT count(*) FROM observations").fetchone() == (0,)


def test_environment_is_restored(monkeypatch):
    monkeypatch.setenv("BROKER_URL", "memory://")      # undone after the test, pass or fail
    assert os.environ["BROKER_URL"] == "memory://"


def test_nothing_leaked():
    assert "BROKER_URL" not in os.environ`,
      explanation:
        "Executable with pytest. The template database is built once and never written to; each test writes only to its own copy, so test_starts_empty passes in any order. test_nothing_leaked passes because monkeypatch removed BROKER_URL after the previous test.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "autouse=True fixtures run for every test without being requested. They are convenient for resetting global state, but they hide dependencies: a reader can't see from the test that it relies on them. Prefer requesting fixtures by name, and keep autouse for resets that truly apply everywhere.",
    },
    {
      type: "text",
      content:
        "7. Debrief. Teardown after yield runs whenever setup reached the yield, and not when setup itself fails or the process is killed. Register each cleanup as soon as its resource exists, with ExitStack or addfinalizer. Dependencies decide setup order, and teardown runs in reverse. Wide scopes share one object, so either keep it immutable or reset it in a function-scoped wrapper, and confirm order-dependence by running a test alone and then with the rest. Use tmp_path, tmp_path_factory and monkeypatch for anything temporary. The lab, Both Sides of the Boundary, puts every lesson in this set together: an atomic producer, a relay that survives failures and a consumer that counts once, under tests that leave no trace.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: A test passes on its own but fails when the whole suite runs. How do you investigate? Look for state that outlives a test: a fixture with a wide scope returning something mutable, module-level globals, environment variables or files written outside tmp_path. Confirm by running the failing test alone, then together with the tests before it, or with the order shuffled. Fix it with function-scoped fixtures, a wrapper that resets shared state, monkeypatch, and per-test temporary directories.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A test should leave the world exactly as it found it. Register every cleanup the moment you create something, and share only what nobody can change.",
    },
  ],
  simulationId: "sim-pytest-fixtures",
  quizId: "quiz-pytest-fixtures",
  tags: ["pytest-fixtures", "testing", "resource-management", "python"],
  published: true,
  version: 1,
});
