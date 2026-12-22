import { LessonSchema } from "../../schemas/lesson";

/** Issue 329: the descriptors section of Atomicity Has Boundaries, expanded into its own lesson. */
export const descriptorsLesson = LessonSchema.parse({
  id: "lesson-descriptors",
  slug: "descriptors",
  title: "The Gatekeeper: Reusable Attribute Validation with Python Descriptors",
  summary:
    "Receiver settings were validated in __init__ and nowhere else, so a later assignment set the gain to NaN, and the receivers that seemed fine shared one value. Learn how Python looks up and assigns attributes, then write one data descriptor that checks every assignment, stores each instance's value separately, and keeps the old value when a new one is refused.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-descriptors",
  estimatedMinutes: 30,
  learningObjectives: [
    "Trace attribute lookup and assignment through the instance __dict__, the class, and data and non-data descriptors",
    "Explain why a descriptor object belongs to the class while each instance's value must be stored on the instance",
    "Implement __set_name__, __get__ and __set__ so that every assignment, not just the one in __init__, is validated",
    "Define an explicit numeric contract (type, finiteness, inclusive bounds) and keep the previous value when an assignment is rejected",
    "Test invalid types, non-finite values, several instances and rejected assignments, and choose between a descriptor, a property and a dataclass",
  ],
  prerequisites: [
    "Different Signals, Different Routes: Runtime Type Dispatch with singledispatch",
    "Carved in Stone: Dataclasses and Value Objects",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The receiver configuration service checks every setting in Receiver.__init__: frequency between 0.1 and 30 MHz, gain between -20 and 60 dB. Two incidents slipped past it. A tuning script set receiver.gain_db = float(\"nan\") long after construction, and nothing checked, because the validation lived only in __init__. Then a well-meaning refactor moved the check into a reusable validator object that stored the value on itself, and every receiver in the building started reporting the same gain. Both bugs come from the same gap: how Python actually reads and writes an attribute.",
    },
    {
      type: "text",
      content:
        "1. How attribute access works. Reading receiver.gain_db does not simply look in one place. For an ordinary attribute, Python checks the instance's own __dict__ and then the class (and its bases). Assigning receiver.band = \"VHF\" always writes to the instance's __dict__, never to the class, so it shadows a class attribute of the same name for that one instance. That's the default. Descriptors are how a class takes over part of it.",
    },
    {
      type: "code",
      language: "python",
      code: `class Receiver:
    band = "HF"                              # a plain class attribute

    def __init__(self):
        self.gain_db = 12.0                  # stored in the instance's __dict__


receiver = Receiver()
print(vars(receiver))                        # {'gain_db': 12.0}
print(receiver.band)                         # HF: not on the instance, found on the class
receiver.band = "VHF"                        # assignment always writes to the instance
print(vars(receiver), Receiver.band)         # {'gain_db': 12.0, 'band': 'VHF'} HF`,
      explanation:
        "Executable. vars(receiver) shows the instance's __dict__. band is found on the class until the assignment puts an entry in the instance's __dict__, after which this instance sees its own value and the class attribute is unchanged.",
    },
    {
      type: "text",
      content:
        "2. Descriptors and precedence. A descriptor is an object stored as a class attribute whose class defines __get__, __set__ or __delete__. When the attribute is accessed through an instance, Python calls those methods instead of reading or writing the value directly. The order matters. A data descriptor, one that defines __set__ or __delete__, takes precedence over the instance's __dict__ for both reading and assignment. A non-data descriptor, with only __get__, is consulted only when the instance's __dict__ has no entry of that name. property is a data descriptor, which is why its setter runs on every assignment; functions are non-data descriptors, which is how methods are bound.",
    },
    {
      type: "code",
      language: "python",
      code: `class Receiver:
    def __init__(self, gain_db):
        self.gain_db = gain_db               # goes through the property's setter

    @property
    def gain_db(self):
        return self._gain_db

    @gain_db.setter
    def gain_db(self, value):
        if not -20 <= value <= 60:
            raise ValueError("gain_db must be from -20 to 60")
        self._gain_db = value


receiver = Receiver(12)
print(type(Receiver.__dict__["gain_db"]))    # <class 'property'>: it lives on the class
receiver.__dict__["gain_db"] = 999           # even an instance entry with the same name...
print(receiver.gain_db)                      # 12: ...loses to the property
try:
    receiver.gain_db = 75
except ValueError as error:
    print(error)                             # every assignment is validated`,
      explanation:
        "Executable. Even an entry placed directly in the instance's __dict__ under the same name loses to the property, because property defines __set__. That precedence is what lets a data descriptor guarantee validation.",
    },
    {
      type: "text",
      content:
        "3. One gatekeeper for many fields. A property works for one attribute on one class. When the same rule repeats, such as a bounded number on frequency, gain and a dozen other settings, write it once as a descriptor class. The class body creates one Bounded object per field, so the descriptor belongs to the class and is shared by every instance. That's why it must never hold an instance's value. __set_name__(owner, name) runs once when the class is created and tells the descriptor which attribute it guards, so messages and storage can use the name. __get__ reads the instance's value, and returns the descriptor itself when accessed on the class. __set__ validates, and only then stores the value in the instance's own __dict__, under the same name, which is safe because the data descriptor still takes precedence.",
    },
    {
      type: "code",
      language: "python",
      code: `import math


class Bounded:
    """A numeric field: int or float (not bool), finite, within [minimum, maximum]."""

    def __init__(self, minimum=None, maximum=None):
        self.minimum = minimum
        self.maximum = maximum

    def __set_name__(self, owner, name):
        self.name = name                     # learned from the class body: "gain_db"

    def __get__(self, instance, owner=None):
        if instance is None:
            return self                      # read on the class: hand back the descriptor
        try:
            return instance.__dict__[self.name]
        except KeyError:
            raise AttributeError(f"{owner.__name__}.{self.name} has not been set") from None

    def __set__(self, instance, value):
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise TypeError(f"{self.name} must be a number, got {type(value).__name__}")
        if not math.isfinite(value):
            raise ValueError(f"{self.name} must be finite, got {value}")
        if self.minimum is not None and value < self.minimum:
            raise ValueError(f"{self.name} must be at least {self.minimum}, got {value}")
        if self.maximum is not None and value > self.maximum:
            raise ValueError(f"{self.name} must be at most {self.maximum}, got {value}")
        instance.__dict__[self.name] = float(value)   # validated first, stored per instance


class Receiver:
    frequency_mhz = Bounded(minimum=0.1, maximum=30.0)
    gain_db = Bounded(minimum=-20.0, maximum=60.0)

    def __init__(self, frequency_mhz, gain_db):
        self.frequency_mhz = frequency_mhz
        self.gain_db = gain_db`,
      explanation:
        "Executable as a module; the next examples import it. The contract is explicit: an int or float but not a bool (bool is a subclass of int), finite, and within inclusive bounds where None means no limit. Values are stored as floats. Every check happens before anything is stored, so a rejected assignment can't leave a half-updated or invalid value behind.",
    },
    {
      type: "code",
      language: "python",
      code: `import math

from bounded import Receiver

first, second = Receiver(14.074, 12), Receiver(7.2, -3)
print(first.gain_db, second.gain_db)          # 12.0 -3.0: separate values, stored as floats
print(Receiver.gain_db.name)                  # gain_db: on the class you get the descriptor
for bad in (75, math.nan, True, "loud"):
    try:
        first.gain_db = bad
    except (TypeError, ValueError) as error:
        print(type(error).__name__, error)
print(first.gain_db)                          # 12.0: every rejected value left it alone`,
      explanation:
        "Executable, with bounded.py beside it. Each receiver keeps its own values, each rejected assignment raises with the field's name, and the stored value is still the last valid one.",
    },
    {
      type: "text",
      content:
        "4. Two ways to get it wrong. Store the value on the descriptor (self.value = value) and every instance of the class shares one slot: the last assignment anywhere wins. That is the second incident. Leave out __set__ and the descriptor becomes non-data: the first assignment writes to the instance's __dict__, which from then on outranks the descriptor, so validation is skipped and the descriptor is bypassed for that instance. Two smaller traps: forgetting the instance is None case in __get__ makes the attribute unreadable on the class, and raising KeyError for a never-assigned value breaks hasattr() and getattr() with a default, which expect AttributeError.",
    },
    {
      type: "code",
      language: "python",
      code: `class SharedValue:
    """Bug: stores the value on the descriptor, which every instance shares."""

    def __get__(self, instance, owner=None):
        return self if instance is None else self.value

    def __set__(self, instance, value):
        self.value = value


class ReadOnlyDefault:
    """No __set__: a non-data descriptor, which the instance's __dict__ outranks."""

    def __get__(self, instance, owner=None):
        return -3.0


class Receiver:
    gain_db = SharedValue()
    offset_db = ReadOnlyDefault()


a, b = Receiver(), Receiver()
a.gain_db, b.gain_db = 12.0, 40.0
print(a.gain_db)                    # 40.0: b's assignment overwrote a's value

print(a.offset_db)                  # -3.0, from __get__
a.offset_db = 99                    # no __set__, so this writes to a.__dict__...
print(a.offset_db, b.offset_db)     # 99 -3.0: ...and the instance entry now wins for a`,
      explanation:
        "Executable. Both classes look reasonable and both fail without an error: one leaks values between instances, the other stops being consulted after the first assignment.",
    },
    {
      type: "text",
      content:
        "5. When to use what. For ordinary application code, reach for the simplest tool that holds the rule. One computed or validated attribute: a property. A record whose fields are checked once and never change: a frozen dataclass with __post_init__, as in Carved in Stone. Parsing untrusted input at a boundary: a schema library such as Pydantic, as in Terms of the Treaty. A descriptor earns its place when the same per-field rule repeats across many attributes or classes and must hold on every assignment. SQLAlchemy columns and the attributes behind Django model fields are descriptors for exactly that reason.",
    },
    {
      type: "text",
      content:
        "6. Testing the contract. Test each kind of rejection on a later assignment, not just in the constructor: wrong types including bool, NaN and infinities, and values just past each bound. After each rejection, assert the old value is still there. Test the bounds themselves, since off-by-one between < and <= is the usual mistake. Use two instances and change one, to catch shared storage. And check the protocol: on the class the attribute is the descriptor, and an unassigned attribute raises AttributeError.",
    },
    {
      type: "code",
      language: "python",
      code: `import math

import pytest

from bounded import Bounded, Receiver


@pytest.mark.parametrize("bad, error", [
    (True, TypeError), ("14", TypeError), (None, TypeError),
    (math.nan, ValueError), (math.inf, ValueError), (60.5, ValueError), (-21, ValueError),
])
def test_rejected_assignment_keeps_the_old_value(bad, error):
    receiver = Receiver(14.0, 12.0)
    with pytest.raises(error, match="gain_db"):
        receiver.gain_db = bad
    assert receiver.gain_db == 12.0


def test_bounds_are_inclusive():
    receiver = Receiver(0.1, -20)
    receiver.frequency_mhz, receiver.gain_db = 30.0, 60
    assert (receiver.frequency_mhz, receiver.gain_db) == (30.0, 60.0)


def test_instances_do_not_share_values():
    a, b = Receiver(14.0, 1.0), Receiver(7.0, 2.0)
    a.gain_db = 30
    assert (a.gain_db, b.gain_db) == (30.0, 2.0)


def test_the_descriptor_protocol():
    assert isinstance(Receiver.gain_db, Bounded)        # class access returns the descriptor
    with pytest.raises(AttributeError):
        Receiver.__new__(Receiver).gain_db              # never assigned`,
      explanation:
        "Executable with pytest, with bounded.py beside it. match=\"gain_db\" checks that the error names the field, which is what makes the message useful when this validator guards fifty of them.",
    },
    {
      type: "text",
      content:
        "7. Debrief. Attribute access goes through the instance's __dict__ and the class, and descriptors intercept it: data descriptors (with __set__) outrank the instance's __dict__, non-data descriptors don't. A validating descriptor lives on the class, learns its name in __set_name__, validates everything before storing, and keeps each value on its instance. Write the contract down and test every rejection, the bounds, several instances and the protocol. Leave No Trace turns to the tests themselves: fixtures that set up resources and always clean them up.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: What is the difference between a data and a non-data descriptor, and why does it matter for validation? A data descriptor defines __set__ (or __delete__) and takes precedence over the instance's __dict__, so every assignment goes through it. A non-data descriptor only defines __get__; an assignment writes straight to the instance's __dict__, which then shadows the descriptor. A validating field must be a data descriptor, and must store each value on the instance, not on itself.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Validate where every write passes, not where the first one happens. Check everything before storing anything, and keep each instance's value with the instance.",
    },
  ],
  simulationId: "sim-descriptors",
  quizId: "quiz-descriptors",
  tags: ["descriptors", "validation", "python", "testing"],
  published: true,
  version: 1,
});
