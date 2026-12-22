import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Leave No Trace: Advanced pytest Fixtures and Resource Lifecycle (issue 329). */
export const pytestFixturesChallenge = CodingChallengeSchema.parse({
  "id": "challenge-pytest-fixtures",
  "title": "Leave No Trace: A Fixture That Always Cleans Up",
  "description": "Write the bodies of two yield fixtures: one that opens a database and a broker and closes them however setup or teardown fails, and one that lends tests shared state and puts it back.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import copy\nimport sqlite3\nfrom contextlib import ExitStack\nfrom dataclasses import dataclass\n\n\n@dataclass\nclass Station:\n    db: sqlite3.Connection\n    broker: object\n\n\ndef station_resources(tmp_path, broker_factory):\n    \"\"\"The body of a pytest yield fixture: set up, yield a Station, tear down.\n\n    The tests wrap it like this:\n\n        @pytest.fixture\n        def station(tmp_path):\n            yield from station_resources(tmp_path, FakeBroker)\n\n    Setup, in this order:\n    1. Open a SQLite connection to tmp_path / \"station.db\" and create\n       observations(id INTEGER PRIMARY KEY, station TEXT NOT NULL).\n    2. Start the broker by calling broker_factory(). It may raise.\n    Then yield Station(db, broker).\n\n    Teardown, in reverse order: broker.close(), then db.close().\n\n    The guarantees:\n    - If broker_factory() raises, the connection is still closed and the\n      error propagates.\n    - If broker.close() raises, the connection is still closed and the\n      error propagates.\n    - Teardown also runs if the generator is closed without being resumed\n      (gen.close()).\n    \"\"\"\n    raise NotImplementedError\n    yield\n\n\ndef isolated_registry(registry: dict):\n    \"\"\"The body of a fixture that lends tests a shared, long-lived dict.\n\n    Yield the same dict object. When the test is done, put it back exactly as\n    it was before: same keys, same values, even values that were changed in\n    place (such as a list that had items appended), and still the same object.\n    \"\"\"\n    raise NotImplementedError\n    yield\n",
  "instructions": "Implement two generators that the tests use as pytest yield fixtures. station_resources(tmp_path, broker_factory) opens a SQLite connection to tmp_path / \"station.db\", creates observations(id INTEGER PRIMARY KEY, station TEXT NOT NULL), calls broker_factory(), and yields Station(db, broker). Teardown closes the broker, then the connection. If broker_factory() raises, the connection is still closed and the error propagates. If broker.close() raises, the connection is still closed and the error propagates. Teardown also runs if the generator is closed without being resumed. isolated_registry(registry) yields the same dict and, when the test is done, restores it in place to exactly what it held before, including values that were changed in place. The tests drive the generators by hand, as pytest does, and also run two tests in order that share one dict.",
  "expectedFunction": "station_resources",
  "hints": [
    "Code after yield runs only if the generator is resumed. When setup raises before yield, it never runs.",
    "contextlib.ExitStack: register each cleanup with stack.callback as soon as its resource exists. They run newest first, all of them, even if one raises.",
    "A with block or try/finally around yield also runs when the generator is closed.",
    "dict(registry) copies only the top level; a list inside is still shared. Use copy.deepcopy, then clear() and update() the original."
  ],
  "timeLimitSeconds": 5,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "setup-yields-ready-resources",
      "name": "Ready to use",
      "description": "The yielded Station has a working database under tmp_path and an open broker.",
      "visibility": "public",
      "testId": "fx_setup_yields_ready_resources",
      "points": 10
    },
    {
      "id": "teardown-in-reverse-order",
      "name": "Reverse order",
      "description": "Teardown closes the broker while the database is still open, then closes the database.",
      "visibility": "public",
      "testId": "fx_teardown_in_reverse_order",
      "points": 15
    },
    {
      "id": "setup-failure-still-closes",
      "name": "Setup can fail",
      "description": "When the broker can't start, the error propagates and the connection already opened is closed.",
      "visibility": "public",
      "testId": "fx_setup_failure_still_closes",
      "points": 15
    },
    {
      "id": "teardown-error-still-closes",
      "name": "Teardown can fail",
      "description": "When closing the broker raises, the error propagates and the database is still closed.",
      "visibility": "hidden",
      "testId": "fx_teardown_error_still_closes",
      "points": 15
    },
    {
      "id": "close-without-resume",
      "name": "Closed, not resumed",
      "description": "Closing the generator after setup still closes everything.",
      "visibility": "hidden",
      "testId": "fx_close_without_resume",
      "points": 10
    },
    {
      "id": "registry-restored-in-place",
      "name": "Put it back",
      "description": "Added, removed and changed-in-place entries are restored, in the same dict object.",
      "visibility": "public",
      "testId": "fx_registry_restored_in_place",
      "points": 15
    },
    {
      "id": "order-independent-first",
      "name": "A test that makes a mess",
      "description": "The first of two tests changes the shared state.",
      "visibility": "public",
      "testId": "fx_order_independent_first",
      "points": 5
    },
    {
      "id": "order-independent-second",
      "name": "The next test starts clean",
      "description": "The second test sees the shared state exactly as it was before the first.",
      "visibility": "public",
      "testId": "fx_order_independent_second",
      "points": 15
    }
  ],
  "tags": [
    "pytest-fixtures",
    "testing",
    "resource-management"
  ]
});
