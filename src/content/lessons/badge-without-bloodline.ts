import { LessonSchema } from "../../schemas/lesson";

export const badgeWithoutBloodlineLesson = LessonSchema.parse({
  id: "lesson-badge-without-bloodline",
  slug: "badge-without-bloodline",
  title: "A Badge Without a Bloodline",
  summary:
    "The watch only accepts checkers descended from its base class, so a vendor's perfectly good client is turned away. Describe dependencies by shape with typing.Protocol, know what a type checker proves and what runtime checks don't, and hold every fake to the same behavioural contract as the real thing.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-badge-without-bloodline",
  estimatedMinutes: 35,
  learningObjectives: [
    "Recognize coupling to a base class that a dependency doesn't need",
    "Distinguish nominal typing, duck typing and structural typing",
    "Define a typing.Protocol and satisfy it without inheritance",
    "Explain what a static type checker guarantees and what @runtime_checkable isinstance checks",
    "Substitute a simple test double for a real dependency through the same protocol",
    "Hold fakes and real implementations to one behavioural contract, with deliberately wrong fakes as negative controls",
  ],
  prerequisites: ["Python classes and methods", "async/await fundamentals", "Basic pytest usage"],
  content: [
    {
      type: "text",
      content:
        "Fort Ledger's watch accepts health checkers only if they inherit from BaseChecker, a class in the fort's own library. Then the fort buys a broker from a vendor. The vendor's client already has exactly the method the watch calls, async check_health() returning True or False, but it inherits from the vendor's classes, not BaseChecker, and the fort can't edit vendor code. So the watch rejects it. The fort writes an adapter class whose only job is to inherit and forward, and every test fake has to inherit from BaseChecker too. What everyone expected: anything that can answer 'are you healthy?' can be watched. What they got: a badge check that asks for a bloodline.",
    },
    {
      type: "code",
      language: "python",
      code: `from abc import ABC, abstractmethod


class BaseChecker(ABC):
    @abstractmethod
    async def check_health(self) -> bool: ...


class Watch:
    def __init__(self) -> None:
        self.checkers: list[BaseChecker] = []

    def add(self, checker: BaseChecker) -> None:
        if not isinstance(checker, BaseChecker):   # asks for ancestry
            raise TypeError("checkers must inherit from BaseChecker")
        self.checkers.append(checker)


class VendorBrokerClient:                          # can't be edited
    async def check_health(self) -> bool:
        return True


Watch().add(VendorBrokerClient())                  # TypeError`,
      explanation:
        "Executable: the last line raises TypeError. The watch needs only one method, but it demands a specific ancestor. That is coupling: the watch depends on more than it uses, so changing or replacing dependencies costs more than it should.",
    },
    {
      type: "text",
      content:
        "1. Three ways to decide what fits. Nominal typing accepts a value because of what it was declared to be: its class names the right ancestor, as BaseChecker requires. Duck typing, Python's everyday style, accepts whatever works when used: if it has a check_health you can await, call it ('if it quacks like a duck'). Duck typing is flexible but checks nothing in advance; a misspelled method fails only when that line runs, perhaps at 3 a.m. Structural typing sits between them: a type is defined by its shape, the members it has, and a static type checker verifies before the program runs that each value passed in has that shape. No ancestry is required.",
    },
    {
      type: "text",
      content:
        "2. typing.Protocol describes the shape. A class that inherits from typing.Protocol declares the members a dependency must have, with their signatures. Any class with matching members satisfies the protocol, whether or not it has ever heard of it. The watch then depends only on what it uses. HealthChecker below is the protocol from the original lesson; the vendor client, a database checker and a test fake all satisfy it without inheriting anything.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from typing import Protocol


class HealthChecker(Protocol):
    async def check_health(self) -> bool: ...


class VendorBrokerClient:                    # no HealthChecker in its ancestry
    async def check_health(self) -> bool:
        return True


class DatabaseChecker:
    def __init__(self, ping) -> None:
        self._ping = ping

    async def check_health(self) -> bool:
        return await asyncio.to_thread(self._ping)


async def all_healthy(checkers: list[HealthChecker]) -> bool:
    for checker in checkers:
        if not await checker.check_health():
            return False
    return True


print(asyncio.run(all_healthy([VendorBrokerClient(), DatabaseChecker(lambda: True)])))  # True`,
      explanation:
        "Executable on Python 3.9+. all_healthy accepts anything with an async check_health() returning bool. Neither class mentions HealthChecker; they satisfy it by having the right method. Note that at runtime Python doesn't check the annotation list[HealthChecker] at all.",
    },
    {
      type: "code",
      language: "python",
      code: `class Lantern:
    def shine(self) -> None: ...


class SyncChecker:
    def check_health(self) -> bool:          # not async
        return True


# A static type checker such as mypy or pyright reports both calls below
# before the program runs: Lantern has no check_health, and SyncChecker's
# check_health returns bool instead of a coroutine. Python itself would
# only fail when the line inside all_healthy runs.
asyncio.run(all_healthy([Lantern()]))
asyncio.run(all_healthy([SyncChecker()]))`,
      explanation:
        "Illustrative: shows what a static type checker reports, not something to run. A type checker compares each argument's members and signatures with the protocol and reports the mismatch, naming the missing or incompatible member. That check happens in your editor or CI, before deployment.",
    },
    {
      type: "text",
      content:
        "3. Static guarantees and runtime validation are different things. A static type checker's guarantee covers the code it analyzed: every call site it checked passes something of the right shape. It says nothing about values built at runtime, such as a plugin loaded from configuration, and Python never enforces annotations while running. When you need a runtime check at a boundary like that, decorate the protocol with @typing.runtime_checkable, which lets isinstance(obj, HealthChecker) work. But that isinstance check is shallow: it only verifies that members with the right names exist. It doesn't compare signatures, doesn't check that a method is async, and doesn't check return types.",
    },
    {
      type: "code",
      language: "python",
      code: `from typing import Protocol, runtime_checkable


@runtime_checkable
class HealthChecker(Protocol):
    async def check_health(self) -> bool: ...


class SyncChecker:
    def check_health(self) -> bool:          # wrong: not async
        return True


class Lantern:
    def shine(self) -> None: ...


print(isinstance(SyncChecker(), HealthChecker))   # True: only the name is checked
print(isinstance(Lantern(), HealthChecker))       # False: no check_health at all`,
      explanation:
        "Executable on Python 3.8+. isinstance with a runtime-checkable protocol catches a missing member, which is useful for rejecting a misconfigured plugin early. It accepts SyncChecker even though awaiting its result would fail. The static type checker is what catches the wrong signature.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Use runtime_checkable isinstance as a cheap guard at boundaries, never as proof that an object behaves correctly. It can't see signatures, async-ness or return values. Behaviour is proven by tests.",
    },
    {
      type: "text",
      content:
        "4. Test doubles come for free. Dependency substitution means swapping one implementation for another without changing the code that uses it. With a protocol, a test double is just a small class with the right method. A hand-written fake is often better than a general-purpose mock: unittest.mock.AsyncMock accepts any attribute, so a test with a typo such as check_heath can pass while checking nothing, and a type checker can't flag it. If you do use a mock, create it with spec=HealthChecker so that unknown attributes fail. What failure is reproduced? A dependency that is down. How is it controlled? A fake checker that returns False or raises, chosen by the test. What is verified? That the code under test reports it correctly, with no real network involved.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

from checkers import all_healthy


class FakeChecker:
    """A test double: satisfies HealthChecker by shape, no inheritance."""

    def __init__(self, healthy: bool) -> None:
        self.healthy, self.calls = healthy, 0

    async def check_health(self) -> bool:
        self.calls += 1
        return self.healthy


def test_one_unhealthy_dependency_fails_the_whole_check():
    up, down = FakeChecker(True), FakeChecker(False)
    assert asyncio.run(all_healthy([up, down])) is False
    assert (up.calls, down.calls) == (1, 1)


def test_all_healthy():
    assert asyncio.run(all_healthy([FakeChecker(True), FakeChecker(True)])) is True`,
      explanation:
        "Executable with pytest, with all_healthy from the protocol example saved as checkers.py. The fake is a real HealthChecker as far as the type checker is concerned, so a typo in its method name would be reported, and the test controls exactly which dependency is down.",
    },
    {
      type: "text",
      content:
        "5. A fake that tells the truth. A fake satisfies a protocol's shape, but nothing checks that it behaves like the real thing. The earlier version of this material showed the risk without meaning to: its in-memory event store kept whole payloads, while its SQLite store saved only the status field, so extra fields came back missing and a payload without a status raised. Tests against the fake passed; production lost data. Write the behaviour down as a contract: what a payload may contain (a JSON object, nested values included), what happens to a duplicate ID (it raises, and the first payload stays), and who owns returned values (the caller, so a store returns a copy, and changing it can't change stored history). Prefer a plain synchronous interface when the implementation is synchronous: an async def that calls sqlite3 still blocks the event loop while it runs, and only looks non-blocking. Make ownership explicit, too: here the caller owns the connection and each append is its own transaction. Catch the specific error you expect: INSERT OR IGNORE silently skips more than duplicates (a NOT NULL or CHECK violation too), so insert normally and translate only a uniqueness IntegrityError into DuplicateEvent.",
    },
    {
      type: "code",
      language: "python",
      code: `"""One protocol, two implementations, one written-down contract."""

import copy
import json
import sqlite3
from typing import Protocol


class DuplicateEvent(Exception):
    """An event with this ID is already stored."""


class EventStore(Protocol):
    def append(self, event_id: str, payload: dict) -> None:
        """Store a copy of payload, a JSON object. Raise DuplicateEvent if
        event_id exists; the stored payload is never replaced."""

    def get(self, event_id: str) -> dict | None:
        """Return a copy the caller may change freely, or None."""


class InMemoryStore:
    def __init__(self) -> None:
        self._events: dict[str, dict] = {}

    def append(self, event_id: str, payload: dict) -> None:
        if event_id in self._events:
            raise DuplicateEvent(event_id)
        self._events[event_id] = copy.deepcopy(payload)  # nested lists too

    def get(self, event_id: str) -> dict | None:
        found = self._events.get(event_id)
        return copy.deepcopy(found) if found is not None else None


class SqliteStore:
    """The caller owns the connection; each append is its own transaction."""

    def __init__(self, db: sqlite3.Connection) -> None:
        self.db = db
        db.execute(
            "CREATE TABLE IF NOT EXISTS events "
            "(event_id TEXT PRIMARY KEY, payload TEXT NOT NULL)"
        )

    def append(self, event_id: str, payload: dict) -> None:
        try:
            with self.db:  # commits on success, rolls back on error
                self.db.execute(
                    "INSERT INTO events VALUES (?, ?)", (event_id, json.dumps(payload))
                )  # the whole payload, not just the fields one test looked at
        except sqlite3.IntegrityError as error:
            if "UNIQUE" not in str(error) and "PRIMARY KEY" not in str(error):
                raise  # some other constraint: not ours to reinterpret
            raise DuplicateEvent(event_id) from error

    def get(self, event_id: str) -> dict | None:
        row = self.db.execute(
            "SELECT payload FROM events WHERE event_id = ?", (event_id,)
        ).fetchone()
        return json.loads(row[0]) if row else None  # a fresh object on every call`,
      explanation:
        "The docstrings on EventStore are the contract. InMemoryStore deep-copies on the way in and out, so nested lists are protected too; SqliteStore stores the whole payload as JSON, and a fresh object comes back from every get. with self.db commits on success and rolls back on an error.",
    },
    {
      type: "text",
      content:
        "Then run the contract against every implementation. A parametrized fixture, or parametrizing the test as below, runs each contract check once per store, so adding a store adds its tests automatically. Keep behaviour that only one implementation has, such as SQLite's rollback, in its own tests rather than the shared contract. And prove the contract can fail: include deliberately wrong fakes, an overwriting one, one that keeps only the status, one that hands out its own dict, and assert that each fails at least one check. A contract that passes a broken fake proves nothing.",
    },
    {
      type: "code",
      language: "python",
      code: `"""The contract runs against every implementation, including deliberately wrong ones."""

import copy
import sqlite3

import pytest

from stores import DuplicateEvent, InMemoryStore, SqliteStore


class OverwritingFake(InMemoryStore):
    """Drift: the last write wins."""

    def append(self, event_id, payload):
        self._events[event_id] = copy.deepcopy(payload)


class StatusOnlyFake(InMemoryStore):
    """Drift: keeps only the field the first tests happened to check."""

    def append(self, event_id, payload):
        if event_id in self._events:
            raise DuplicateEvent(event_id)
        self._events[event_id] = {"status": payload["status"]}


class SharingFake(InMemoryStore):
    """Drift: hands out its own dict, so callers can change stored history."""

    def get(self, event_id):
        return self._events.get(event_id)


def sqlite_store():
    return SqliteStore(sqlite3.connect(":memory:"))


REAL = {"memory": InMemoryStore, "sqlite": sqlite_store}
DRIFTED = {
    "overwriting": OverwritingFake,
    "status-only": StatusOnlyFake,
    "sharing": SharingFake,
}
PAYLOAD = {"status": "shipped", "items": [{"sku": "rope", "qty": 2}], "note": None}


def stores_round_trip_the_whole_payload(store):
    store.append("e1", PAYLOAD)
    assert store.get("e1") == PAYLOAD
    assert store.get("missing") is None


def first_write_wins(store):
    store.append("e1", PAYLOAD)
    with pytest.raises(DuplicateEvent):
        store.append("e1", {"status": "lost"})
    assert store.get("e1") == PAYLOAD


def returned_values_are_the_callers_own(store):
    sent = copy.deepcopy(PAYLOAD)
    store.append("e1", sent)
    sent["items"].append({"sku": "lamp", "qty": 1})  # changing the input afterwards
    got = store.get("e1")
    got["items"][0]["qty"] = 99  # changing the output
    assert store.get("e1") == PAYLOAD


CONTRACT = [
    stores_round_trip_the_whole_payload,
    first_write_wins,
    returned_values_are_the_callers_own,
]


@pytest.mark.parametrize("make", REAL.values(), ids=REAL.keys())
@pytest.mark.parametrize("check", CONTRACT, ids=lambda c: c.__name__)
def test_real_stores_meet_the_contract(make, check):
    check(make())


@pytest.mark.parametrize("make", DRIFTED.values(), ids=DRIFTED.keys())
def test_the_contract_catches_every_drifted_fake(make):
    failures = 0
    for check in CONTRACT:
        try:
            check(make())
        except (AssertionError, KeyError, pytest.fail.Exception):
            failures += 1
    assert failures >= 1  # a contract that passes a wrong fake proves nothing


def test_sqlite_rolls_back_a_failed_append():
    # SQLite-specific: belongs here, not in the shared contract.
    db = sqlite3.connect(":memory:")
    store = SqliteStore(db)
    with pytest.raises(TypeError):
        store.append(
            "e1", {"when": object()}
        )  # not JSON: json.dumps fails before INSERT
    assert store.get("e1") is None and not db.in_transaction


def test_sqlite_does_not_hide_other_integrity_errors():
    db = sqlite3.connect(":memory:")
    db.execute(
        "CREATE TABLE events (event_id TEXT PRIMARY KEY, "
        "payload TEXT NOT NULL CHECK (length(payload) < 20))"
    )
    with pytest.raises(sqlite3.IntegrityError, match="CHECK"):
        SqliteStore(db).append("e1", PAYLOAD)`,
      explanation:
        "Executable with pytest, with stores.py beside it. Two real stores run all three checks; three drifted fakes are negative controls, each caught by a different check. The SQLite-specific tests show a failed append leaving no transaction open, and a CHECK violation that is not misreported as a duplicate.",
    },
    {
      type: "text",
      content:
        "6. Debrief. Depend on what you use. A typing.Protocol states the shape a dependency must have, so the vendor's client, your own checkers and your test fakes all fit without a shared ancestor. A static type checker verifies that shape at every call site it analyzes; at runtime, @runtime_checkable isinstance checks only that the names exist. Use each for what it can actually prove, and use tests for behaviour: one contract, run against every implementation and against fakes that are wrong on purpose.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "PRINCIPLE: Check the badge, not the bloodline. Describe what a dependency must be able to do, and let anything that can do it serve.",
    },
  ],
  simulationId: "sim-badge-without-bloodline",
  quizId: "quiz-badge-without-bloodline",
  tags: ["typing", "protocol", "structural-typing", "dependency-injection", "test-doubles", "pytest"],
  published: true,
  version: 2,
});
