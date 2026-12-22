import { LessonSchema } from "../../schemas/lesson";

/** Issue 338: the dataclasses section of Correct at the Boundary, corrected and expanded. */
export const dataclassesAndValueObjectsLesson = LessonSchema.parse({
  id: "lesson-dataclasses-and-value-objects",
  slug: "dataclasses-and-value-objects",
  title: "Carved in Stone: Dataclasses and Value Objects",
  summary:
    "A correction tool changed a reading in place, and the audit trail changed with it, because both held the same object. Use dataclasses to build value objects that compare by value and can't be changed, know where frozen stops protecting you, enforce real invariants in __post_init__, and keep payloads, values and persisted records apart.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-dataclasses-and-value-objects",
  estimatedMinutes: 30,
  learningObjectives: [
    "Explain what @dataclass generates, and distinguish value equality from identity",
    "Use frozen and slots for value objects, and explain why frozen immutability is shallow",
    "Give each instance its own mutable default with default_factory",
    "Enforce domain invariants explicitly in __post_init__, knowing that dataclasses do not check annotations, and derive changed values with dataclasses.replace",
    "Separate external payloads, domain value objects and persisted entities, and test defaults, immutability limits, replacement and invariants",
  ],
  prerequisites: ["Terms of the Treaty: Service Contracts and Compatibility"],
  content: [
    {
      type: "text",
      content:
        "The Signal Basin correction tool keeps an audit trail: before a clerk changes an observation's reading, the tool appends the current reading to the observation's history. Last week an auditor found that every history entry for observation 42 showed the corrected value, as if the bad reading had never existed. The tool had appended the reading object to the history, then changed that same object's signal in place. The history and the observation held one object, so changing it changed both. A value that can be changed after it is shared is not a value; it is a hidden shared variable.",
    },
    {
      type: "text",
      content:
        "1. What @dataclass generates. The @dataclass decorator reads a class's annotated fields and writes the boilerplate: __init__ to set them, __repr__ to print them, and __eq__ to compare instances field by field. It does not make instances hashable by default. A class with value-based equality that can also be changed would break any set or dict it was in, so a plain dataclass sets __hash__ to None. Further options switch on more generated behavior: frozen, slots, ordering, keyword-only fields.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass


@dataclass
class Reading:
    frequency_mhz: float
    signal_db: float


a = Reading(14.074, -12.5)
b = Reading(14.074, -12.5)
print(a)                      # Reading(frequency_mhz=14.074, signal_db=-12.5)
print(a == b, a is b)         # True False: equal values, two objects
print(Reading.__hash__)       # None: mutable and comparable, so not hashable`,
      explanation: "Executable. == asks whether two objects have equal values; is asks whether they are the same object.",
    },
    {
      type: "text",
      content:
        "2. Value or identity? Domain objects come in two kinds. A value object is defined entirely by its values: two readings of -12.5 dB at 14.074 MHz from the same receiver are interchangeable, the way two five-dollar bills are. Value objects should compare by value and never change; to \"change\" one, you create a new one. An entity has an identity that persists while its values change: observation 42 is the same observation at version 3 and at version 4, even though its reading differs. Entities compare by identity (usually an id) and may change in place, under the rules of whatever stores them. The audit trail bug came from treating a value as if it were an entity, changing it in place while other code still held it.",
    },
    {
      type: "text",
      content:
        "3. frozen and slots. frozen=True makes the generated __setattr__ raise FrozenInstanceError, so ordinary assignment to a field fails, and because the fields can no longer change, the dataclass also generates __hash__, so instances work as set members and dict keys. slots=True gives the class __slots__ instead of a per-instance __dict__: instances use less memory, and assigning an attribute that isn't a field raises AttributeError, which catches typos. Frozen is a guard against accidents, not a security boundary: object.__setattr__ bypasses it, which is exactly what __post_init__ uses to normalize a frozen instance (section 6).",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import FrozenInstanceError, dataclass


@dataclass(frozen=True, slots=True)
class RadioObservation:
    frequency_mhz: float
    signal_db: float
    receiver: str


a = RadioObservation(14.074, -12.5, "KK7QEA")
print(hash(a) == hash(RadioObservation(14.074, -12.5, "KK7QEA")))   # True: usable as a dict key

try:
    a.signal_db = -3.0
except FrozenInstanceError as error:
    print("frozen:", error)

try:
    object.__setattr__(a, "signal_dB", -3.0)    # a typo, through the escape hatch
except AttributeError as error:
    print("slots:", error)                       # no __dict__ to put a new attribute in

print(RadioObservation("fast", None, 42))        # created: annotations are not checked`,
      explanation:
        "Executable. The last line is the important distinction: a dataclass records type annotations but does not check them at runtime. \"fast\" is not a float, None is not a float, and 42 is not a string, and the object is created anyway. A type checker such as mypy would flag that call in your code, but not data arriving at runtime.",
    },
    {
      type: "text",
      content:
        "4. Immutability is shallow. frozen stops you from assigning a new object to a field. It does nothing to the object already in the field. A frozen dataclass holding a list still holds a list, and anyone with a reference can append to it. The instance also becomes unhashable in practice, because hashing a frozen dataclass hashes its fields, and a list cannot be hashed. Use immutable types inside value objects: a tuple instead of a list, a frozenset instead of a set, or another frozen dataclass.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass


@dataclass(frozen=True)
class Batch:
    station: str
    readings: list[float]


batch = Batch("basin-north", [-12.5, -13.0])
batch.readings.append(99.0)        # allowed: frozen stops assignment, not mutation
print(batch)                       # Batch(station='basin-north', readings=[-12.5, -13.0, 99.0])
try:
    hash(batch)
except TypeError as error:
    print(error)                   # unhashable type: 'list'


@dataclass(frozen=True)
class SealedBatch:
    station: str
    readings: tuple[float, ...]


sealed = SealedBatch("basin-north", (-12.5, -13.0))
print(hash(sealed) == hash(SealedBatch("basin-north", (-12.5, -13.0))))   # True`,
      explanation:
        "Executable. If callers may pass a list, convert it to a tuple in __post_init__ so the value object never shares the caller's list.",
    },
    {
      type: "text",
      content:
        "5. Defaults and default_factory. A default value in a class body is created once, when the class is defined, and shared by every instance that uses it. For an immutable default (0, None, an empty tuple) that is harmless. For a list it would mean every instance appending to the same list, so dataclasses refuse a list, dict or set default outright. field(default_factory=list) calls list() for each new instance instead, so each one gets its own.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass, field

try:
    @dataclass
    class Shared:
        notes: list[str] = []
except ValueError as error:
    print(error)            # mutable default <class 'list'> for field notes is not allowed: use default_factory


@dataclass
class Logbook:
    station: str
    notes: list[str] = field(default_factory=list)   # a new list for every instance


north, south = Logbook("north"), Logbook("south")
north.notes.append("antenna realigned")
print(north.notes, south.notes)      # ['antenna realigned'] []`,
      explanation:
        "Executable. The check only recognizes unhashable defaults such as list, dict and set. A default instance of your own mutable class is not caught, and is shared just the same.",
    },
    {
      type: "text",
      content:
        "6. Annotations are not validation: enforce invariants yourself. A domain invariant is a rule that must hold for every instance, such as \"a signal is between -200 and 50 dB\" or \"a reading names its receiver\". Since dataclasses check nothing, put invariants in __post_init__, which the generated __init__ calls after setting the fields. Raise ValueError for a violation, so an invalid value object can never exist. __post_init__ is also the place to normalize, for example by stripping and uppercasing a call sign. In a frozen class, normalizing means setting the field with object.__setattr__(self, name, value), the one sanctioned use of the escape hatch.",
    },
    {
      type: "text",
      content:
        "7. Changing a value: dataclasses.replace. To change a value object, make a new one. dataclasses.replace(obj, field=new_value) copies every other field from obj and builds the new instance through __init__, so __post_init__ runs again and the new value is validated like any other. The original is untouched, so anything that held it, such as the audit trail, still sees the old value. Fields declared with init=False cannot be passed to replace, because __init__ does not accept them.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass, replace


@dataclass(frozen=True, slots=True)
class SignalReading:
    frequency_mhz: float
    signal_db: float
    receiver: str

    def __post_init__(self) -> None:
        if not -200 <= self.signal_db <= 50:
            raise ValueError(f"signal_db must be from -200 to 50, got {self.signal_db}")
        if not self.receiver.strip():
            raise ValueError("receiver is required")
        # Frozen: normalizing means setting the field through object.__setattr__.
        object.__setattr__(self, "receiver", self.receiver.strip().upper())


reading = SignalReading(14.074, -12.5, " kk7qea ")
print(reading.receiver)                        # KK7QEA

corrected = replace(reading, signal_db=-9.0)   # a new object, validated again
print(reading.signal_db, corrected.signal_db)  # -12.5 -9.0

try:
    replace(reading, signal_db=999)
except ValueError as error:
    print(error)                               # signal_db must be from -200 to 50, got 999`,
      explanation:
        "Executable. With this class, the audit trail bug cannot happen: the history keeps the old reading, and a correction produces a new one. These checks assume the right types; passing None for signal_db raises TypeError from the comparison. Check types explicitly as well if the values can come from untrusted code.",
    },
    {
      type: "text",
      content:
        "8. Payloads, values and entities. Three kinds of object meet at a service boundary, and each has a different job. The external payload is untrusted data in the provider's or client's shape. Validate it with Pydantic, which checks types and constraints and produces precise errors for the caller. The domain value is what your service decided to do, in your own terms: a frozen dataclass with invariants, created from the validated payload and passed through business logic. The persisted entity is a stored record with an identity and a version, changed only through the storage layer, under optimistic concurrency from Two Clerks, One Ledger. Keeping them separate lets the payload's shape change without touching business logic, and keeps business logic from ever seeing unvalidated data.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass

from pydantic import BaseModel, Field


class CorrectionRequest(BaseModel):
    """External payload: untrusted JSON, validated at the boundary."""
    signal_db: float = Field(ge=-200, le=50)
    expected_version: int = Field(ge=1)


@dataclass(frozen=True, slots=True)
class Correction:
    """Domain value: what the service decided to do, equal by value, never changed."""
    observation_id: int
    signal_db: float
    expected_version: int


@dataclass(eq=False)
class Observation:
    """Persisted entity: one row, the same record across versions."""
    id: int
    signal_db: float
    version: int

    def __eq__(self, other: object) -> bool:
        return isinstance(other, Observation) and other.id == self.id

    def __hash__(self) -> int:
        return hash(self.id)


body = CorrectionRequest.model_validate_json('{"signal_db": -12.0, "expected_version": 3}')
change = Correction(42, body.signal_db, body.expected_version)
print(change)                                                      # Correction(observation_id=42, ...)
print(Observation(42, -15.0, 3) == Observation(42, -12.0, 4))      # True: the same record`,
      explanation:
        "Executable with Pydantic v2. eq=False stops the dataclass from generating field-by-field equality, so the entity can compare and hash by id. This shape reappears in the Observation Correction Service lab.",
    },
    {
      type: "text",
      content:
        "9. Testing value objects. Test the behaviors you rely on, including the limits. Check that two instances get independent default lists, and that frozen fields reject assignment, while documenting that a mutable field inside can still change. Check that replace returns a new, validated object and leaves the original alone, and that each invariant rejects the values just outside its range. These tests are small and fast, and they turn the class's rules into documentation that cannot drift.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import FrozenInstanceError, replace

import pytest

from models import Batch, Logbook, SignalReading   # the classes from sections 4, 5 and 7


def test_each_instance_gets_its_own_default_list():
    north, south = Logbook("north"), Logbook("south")
    north.notes.append("antenna realigned")
    assert south.notes == []


def test_frozen_is_shallow():
    batch = Batch("basin-north", [-12.5])
    with pytest.raises(FrozenInstanceError):
        batch.readings = []
    batch.readings.append(99.0)               # documents the limitation
    assert batch.readings == [-12.5, 99.0]


def test_replace_builds_a_new_validated_object():
    reading = SignalReading(14.074, -12.5, "kk7qea")
    corrected = replace(reading, signal_db=-9.0)
    assert (reading.signal_db, corrected.signal_db) == (-12.5, -9.0)
    assert corrected.receiver == "KK7QEA"
    with pytest.raises(ValueError):
        replace(reading, signal_db=999)


@pytest.mark.parametrize("signal_db", [-200.5, 50.5, 999])
def test_out_of_range_signals_are_rejected(signal_db):
    with pytest.raises(ValueError):
        SignalReading(14.074, signal_db, "KK7QEA")`,
      explanation: "Executable with pytest, with those classes saved as models.py.",
    },
    {
      type: "text",
      content:
        "10. Debrief. @dataclass writes __init__, __repr__ and __eq__ for you. Value objects compare by value and never change, while entities keep an identity while their values change. frozen blocks assignment and makes instances hashable, and slots saves memory and catches typos, but immutability is shallow, so hold tuples rather than lists. Use default_factory for mutable defaults. Annotations are not checked, so enforce invariants in __post_init__, and derive changed values with replace, which validates again. Validate payloads with Pydantic, model decisions as frozen values, and change entities only through storage. Tools of the Trade adds two small Python techniques that hold a service's boundaries together: configured callables and exception translation.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Make invalid values impossible to create and valid values impossible to change. Everything that holds one can then trust it.",
    },
  ],
  simulationId: "sim-dataclasses-and-value-objects",
  quizId: "quiz-dataclasses-and-value-objects",
  tags: ["dataclasses", "value-objects", "immutability", "domain-modeling", "python"],
  published: true,
  version: 1,
});
