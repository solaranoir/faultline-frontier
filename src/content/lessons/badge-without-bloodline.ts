import { LessonSchema } from "../../schemas/lesson";

export const badgeWithoutBloodlineLesson = LessonSchema.parse({
  id: "lesson-badge-without-bloodline",
  slug: "badge-without-bloodline",
  title: "A Badge Without a Bloodline",
  summary:
    "The watch only accepts checkers descended from its base class, so a vendor's perfectly good client is turned away. Describe dependencies by shape with typing.Protocol, and know what a type checker proves and what runtime checks don't.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-badge-without-bloodline",
  estimatedMinutes: 25,
  learningObjectives: [
    "Recognize coupling to a base class that a dependency doesn't need",
    "Distinguish nominal typing, duck typing and structural typing",
    "Define a typing.Protocol and satisfy it without inheritance",
    "Explain what a static type checker guarantees and what @runtime_checkable isinstance checks",
    "Substitute a simple test double for a real dependency through the same protocol",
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
        "5. Debrief. Depend on what you use. A typing.Protocol states the shape a dependency must have, so the vendor's client, your own checkers and your test fakes all fit without a shared ancestor. A static type checker verifies that shape at every call site it analyzes; at runtime, @runtime_checkable isinstance checks only that the names exist. Use each for what it can actually prove, and use tests for behaviour.",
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
  version: 1,
});
