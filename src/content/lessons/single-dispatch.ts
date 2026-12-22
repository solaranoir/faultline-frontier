import { LessonSchema } from "../../schemas/lesson";

/** Issue 329: the singledispatch section of Atomicity Has Boundaries, expanded into its own lesson. */
export const singleDispatchLesson = LessonSchema.parse({
  id: "lesson-single-dispatch",
  slug: "single-dispatch",
  title: "Different Signals, Different Routes: Runtime Type Dispatch with singledispatch",
  summary:
    "A broken sensor sent True, and the ingestion pipeline recorded it as a 1.0 dB reading. Replace a growing isinstance chain with functools.singledispatch, register implementations four ways, predict which one a subclass gets (bool included), fail loudly on types nobody planned for, and inspect the registry in tests.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-single-dispatch",
  estimatedMinutes: 25,
  learningObjectives: [
    "Explain how functools.singledispatch chooses an implementation from the runtime type of the first argument, and what it ignores",
    "Register implementations with an annotation, an explicit type, the call form and a union type",
    "Predict dispatch for subclasses using the method resolution order, including bool, which is a subclass of int",
    "Write a base implementation that fails loudly, and inspect normalize.registry and normalize.dispatch() in tests",
    "Test both the expected routes and the types nobody planned for",
  ],
  prerequisites: [
    "The Echo That Arrived Twice: Replay-Safe Consumers",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Station reports reach the ledger office from three generations of equipment. Readings arrive as strings with stray spaces, ints, floats, Decimals from the billing export, and tuples from the old relay. The function that cleans them, normalize(), has grown into fourteen isinstance branches, and the order of the branches matters in ways nobody wrote down. Last week a sensor with a stuck relay started sending True. The int branch came before any check for bool, so True became a 1.0 dB reading, and the atlas drew a signal that wasn't there.",
    },
    {
      type: "text",
      content:
        "1. Dispatch on the runtime type. functools.singledispatch turns a function into a generic function: a base implementation plus one registered implementation per type. Each call looks at the runtime type of the first positional argument and runs the most specific implementation registered for it. Adding a type means adding a function, not editing a chain. Two limits to know: only the first argument counts, never the others, and it must be passed positionally, because normalize(value=1) raises TypeError (normalize requires at least 1 positional argument).",
    },
    {
      type: "code",
      language: "python",
      code: `from functools import singledispatch


@singledispatch
def normalize(value):
    raise TypeError(f"cannot normalize {type(value).__name__}")


@normalize.register
def _(value: str) -> str:
    return value.strip()


@normalize.register
def _(value: float) -> float:
    return round(value, 2)


print(repr(normalize("  KX-7 ")))     # 'KX-7'
print(normalize(-14.074123))          # -14.07
for raw in (b"KX-7", 14):
    try:
        normalize(raw)
    except TypeError as error:
        print(error)                  # cannot normalize bytes, then: cannot normalize int`,
      explanation:
        "Executable. 14 is an int, and int is not a subclass of float, so it falls through to the base function even though the float implementation would have handled it. The base function is where unplanned types land, so it raises.",
    },
    {
      type: "text",
      content:
        "2. Four ways to register. With an annotation, @normalize.register reads the type from the first parameter. With an explicit type, @normalize.register(list) needs no annotation, and stacking two of them registers one function for both types. The call form, normalize.register(Decimal, function), registers a function defined elsewhere, which is how a plugin or another module adds a type. Since Python 3.11 an annotation can be a union such as int | float, which registers the function for each member.",
    },
    {
      type: "code",
      language: "python",
      code: `from decimal import Decimal
from functools import singledispatch


@singledispatch
def normalize(value):
    raise TypeError(f"cannot normalize {type(value).__name__}")


@normalize.register                       # 1. from the first parameter's annotation
def _(value: str) -> str:
    return value.strip()


@normalize.register(list)                 # 2. naming the type: needed for stacking
@normalize.register(tuple)
def _(value) -> list:
    return [normalize(item) for item in value]


def _decimal(value: Decimal) -> float:
    return round(float(value), 2)


normalize.register(Decimal, _decimal)     # 3. the call form, for a function defined elsewhere


@normalize.register
def _(value: int | float) -> float:       # 4. a union registers each member (Python 3.11+)
    return round(float(value), 2)


print(normalize((" a ", Decimal("1.005"), 7, 2.5)))   # ['a', 1.0, 7.0, 2.5]`,
      explanation:
        "Executable. One result deserves a second look: Decimal(\"1.005\") becomes 1.0, not 1.01, because float(Decimal(\"1.005\")) is slightly less than 1.005. Dispatch did its job; the conversion lost precision. For money, keep Decimal and round with quantize() instead of converting to float.",
    },
    {
      type: "text",
      content:
        "3. Subclasses and the bool trap. When no implementation is registered for the exact type, singledispatch walks the type's method resolution order (MRO) and uses the first class that has one. A str subclass therefore uses the str implementation, which is usually what you want. bool is a subclass of int, so registering int also registers, silently, a route for True and False. The fix is to register bool itself, which is more specific than int and so takes precedence. Abstract base classes take part too: registering collections.abc.Sequence would also catch str, unless str has a registration of its own. If two registered abstract classes are equally specific for a type, the call raises RuntimeError instead of guessing.",
    },
    {
      type: "code",
      language: "python",
      code: `from functools import singledispatch


@singledispatch
def normalize(value):
    raise TypeError(f"cannot normalize {type(value).__name__}")


@normalize.register
def _(value: int) -> float:
    return float(value)


class StationCode(str):
    pass


print(normalize(True))                # 1.0: bool is a subclass of int, so it took int's route
print(bool.__mro__)                   # (<class 'bool'>, <class 'int'>, <class 'object'>)


@normalize.register
def _(value: bool):
    raise TypeError("a reading of True is a bug upstream")


try:
    normalize(True)
except TypeError as error:
    print(error)                      # the most specific registration now wins

try:
    normalize(StationCode("KX-7"))    # no str implementation yet: falls through to object
except TypeError as error:
    print(error)                      # cannot normalize StationCode`,
      explanation:
        "Executable. The output shows bool's MRO, (bool, int, object), and how registering bool changes the route for True. StationCode, a str subclass, falls through to the base function only because this example registers no str implementation.",
    },
    {
      type: "text",
      content:
        "4. The fallback is a decision. The base function runs for every type without a registration, including types nobody imagined when the function was written. Returning the value unchanged feels forgiving, but it lets bytes, dicts and sentinel objects flow into storage looking like data. Raise TypeError naming the type instead, so the first unexpected input is a visible failure at the boundary, not a mystery three services later.",
    },
    {
      type: "text",
      content:
        "5. Inspect the registry. A singledispatch function exposes its table. normalize.registry is a read-only mapping from each registered type to its function, with object mapped to the base function. normalize.dispatch(SomeType) returns the function that a value of that type would get, without calling it. Tests can use both to check that the routes are exactly the intended ones, and a debugging session can use them to answer \"which function will this value hit?\"",
    },
    {
      type: "code",
      language: "python",
      code: `from decimal import Decimal
from functools import singledispatch


@singledispatch
def normalize(value):
    raise TypeError(f"cannot normalize {type(value).__name__}")


@normalize.register
def _(value: int) -> float:
    return float(value)


@normalize.register
def _(value: bool):
    raise TypeError("bool is not a reading")


print(sorted(t.__name__ for t in normalize.registry))        # ['bool', 'int', 'object']
print(normalize.dispatch(bool) is normalize.dispatch(int))   # False: bool has its own
print(normalize.dispatch(Decimal) is normalize.registry[object])   # True: Decimal falls back`,
      explanation:
        "Executable. dispatch() answers for types, not values, so it can check routes for types that are awkward to construct. Comparing against registry[object] is how to ask \"does this type fall back?\"",
    },
    {
      type: "text",
      content:
        "6. Methods, and when not to dispatch on type. Inside a class, functools.singledispatchmethod dispatches on the first argument after self. Type dispatch is the right tool when behaviour depends on the kind of value and the set of kinds is open: plugins, parsers, normalizers. It is the wrong tool when behaviour depends on the value itself (use ordinary conditions), on two arguments at once, or on classes you own, where a method on each class is simpler. Structural pattern matching (match and case) suits a closed set of shapes that you want to see in one place.",
    },
    {
      type: "code",
      language: "python",
      code: `from functools import singledispatchmethod


class Ingestor:
    def __init__(self, station: str):
        self.station = station

    @singledispatchmethod
    def accept(self, value):
        raise TypeError(f"{self.station}: cannot accept {type(value).__name__}")

    @accept.register
    def _(self, value: str) -> str:
        return f"{self.station}: note {value.strip()!r}"

    @accept.register
    def _(self, value: float) -> str:
        return f"{self.station}: reading {value:.1f} dB"


ingestor = Ingestor("KX-7")
print(ingestor.accept(" fog "))     # KX-7: note 'fog'
print(ingestor.accept(-12.25))      # KX-7: reading -12.2 dB`,
      explanation:
        "Executable. The registered methods receive self like any method; dispatch happens on value. -12.25 prints as -12.2 because formatting rounds halves to even.",
    },
    {
      type: "text",
      content:
        "7. Testing dispatch. Test every registered route with a typical value, plus the subclass you expect to share a route, such as a str subclass. Test the surprises: bool, bytes, dict and None should fail, and the error should name the type. Test value rules, such as rejecting NaN, separately from routing. Then pin the table itself, so that a registration added or removed by accident fails a test instead of changing behaviour quietly.",
    },
    {
      type: "code",
      language: "python",
      code: `import math

import pytest

from normalizer import normalize


class StationCode(str):
    pass


@pytest.mark.parametrize(
    "raw, expected",
    [("  KX-7 ", "KX-7"), (StationCode(" KX-9"), "KX-9"), (7, 7.0), (-14.074, -14.07),
     ((1, " a"), [1.0, "a"])],
)
def test_each_registered_route(raw, expected):
    assert normalize(raw) == expected


@pytest.mark.parametrize("raw", [True, b"KX-7", {"signal": 1}, None])
def test_unexpected_types_fail_loudly(raw):
    with pytest.raises(TypeError, match=type(raw).__name__):   # the message names the type
        normalize(raw)


@pytest.mark.parametrize("raw", [math.nan, math.inf])
def test_non_finite_readings_are_rejected(raw):
    with pytest.raises(ValueError):
        normalize(raw)


def test_the_registry_has_exactly_the_routes_we_meant():
    assert set(normalize.registry) == {object, str, bool, int, float, list, tuple}
    assert normalize.dispatch(bool) is not normalize.dispatch(int)`,
      explanation:
        "Executable with pytest, with the normalizer saved as normalizer.py beside it. The last test fails if anyone registers a new type without updating the expected set, which forces that decision into review.",
    },
    {
      type: "text",
      content:
        "8. Debrief. singledispatch chooses an implementation from the runtime type of the first positional argument, walking the MRO when there is no exact registration. Register with annotations, explicit types, the call form or unions. Register bool on purpose whenever int is registered, make the base function raise, and use registry and dispatch() to test the table. The Gatekeeper moves from routing values by type to guarding attributes: validating every assignment to a field, everywhere it is used.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: You registered an int implementation with singledispatch, and True started producing results. Why, and what do you do? bool is a subclass of int, and singledispatch uses the most specific registered class in the MRO, which for bool is int. Register bool explicitly with the behaviour you want, usually raising, and add a test that checks normalize.dispatch(bool) is not the int implementation.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Every type should take a route you chose. Register the ones you expect, refuse the rest loudly, and test the table.",
    },
  ],
  simulationId: "sim-single-dispatch",
  quizId: "quiz-single-dispatch",
  tags: ["functools", "singledispatch", "python", "testing"],
  published: true,
  version: 1,
});
