import { LessonSchema } from "../../schemas/lesson";

/** The Dispatch Manifest (issue 337): TypedDict shapes, absent versus null, what mypy misses, and runtime validation at the boundary. */
export const dispatchManifestLesson = LessonSchema.parse({
  id: "lesson-dispatch-manifest",
  slug: "dispatch-manifest",
  title: "The Dispatch Manifest: TypedDict and Boundary Validation",
  summary:
    "A missing key and a key set to None are different facts, and TypedDict can say which one a field allows. Learn total=False, Required, NotRequired and nullable values, where mypy's checks stop, and why a TypedDict still needs validating where JSON enters.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-dispatch-manifest",
  estimatedMinutes: 25,
  learningObjectives: [
    "Declare required, possibly absent and nullable fields with TypedDict, total=False, Required and NotRequired.",
    "Read possibly absent keys and nullable values safely, and name an access mypy accepts that can still raise KeyError.",
    "Explain why TypedDict checks nothing at runtime, and validate untrusted dictionaries at the boundary.",
  ],
  prerequisites: [
    "Preserve the Contract: ParamSpec and Typed Decorators",
    "Terms of the Treaty: Service Contracts and Compatibility",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The radio relay's observations arrive as JSON. Some carry a signal strength; some don't; some carry an operator note set to null. The code treats all three the same, and a missing key crashed the overnight report. Describe the shape precisely, then check it where the data comes in.",
    },
    {
      type: "text",
      content:
        "1. Absent is not null. A key that may be missing and a key that is always present but may hold None are different contracts. In a TypedDict, every key is required by default. NotRequired[T] marks one key that may be absent; total=False makes every key optional, and Required[T] then marks the exceptions. A nullable value is T | None, and it says nothing about whether the key is present.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Absent keys and None values are different things, and TypedDict says which."""

from typing import NotRequired, Required, TypedDict


class Observation(TypedDict):
    callsign: str
    frequency_khz: float
    signal_db: NotRequired[float]  # the key may be absent
    operator_note: str | None  # the key is always present; its value may be None


class Draft(TypedDict, total=False):  # every key optional...
    callsign: Required[str]  # ...except this one
    frequency_khz: float


ok: Observation = {"callsign": "KK7QEA", "frequency_khz": 7074.0, "operator_note": None}
full: Observation = {
    "callsign": "KK7QEA", "frequency_khz": 7074.0, "signal_db": -12.5, "operator_note": "clear",
}
draft: Draft = {"callsign": "KK7QEA"}

missing: Observation = {"callsign": "KK7QEA", "frequency_khz": 7074.0}  # mypy error: [typeddict-item]
extra: Observation = {"callsign": "KK7QEA", "frequency_khz": 7074.0, "operator_note": None, "band": "40m"}  # mypy error: [typeddict-unknown-key]
wrong: Draft = {"frequency_khz": 7074.0}  # mypy error: [typeddict-item]


def strength(obs: Observation) -> float:
    return obs["signal_db"]  # mypy --strict accepts this; it raises KeyError when absent


def strength_or_default(obs: Observation) -> float:
    return obs.get("signal_db", -120.0)  # absent key handled


def note_length(obs: Observation) -> int:
    return len(obs["operator_note"])  # mypy error: [arg-type]


def note_length_safe(obs: Observation) -> int:
    note = obs["operator_note"]
    return 0 if note is None else len(note)  # None handled`,
      explanation:
        "mypy --strict reports the four marked lines: a missing required key, an unknown key, a missing Required key in a total=False TypedDict [typeddict-item], and len() on a value that may be None [arg-type]. The safe versions, .get() with a default and an explicit None check, pass.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "mypy accepts obs['signal_db'] even though signal_db is NotRequired, and the line raises KeyError when the key is absent. Pyright reports that access by default; mypy doesn't. For a key that may be missing, use .get() or check 'signal_db' in obs first.",
    },
    {
      type: "text",
      content:
        "2. Erased at runtime. A TypedDict is a plain dict at runtime: nothing checks keys or types when one is created, so a dict with the wrong shape flows on until something indexes it. The class does keep its key sets (__required_keys__ and __optional_keys__), which a validator can use. Validate where untrusted data enters, the same boundary Terms of the Treaty describes for provider responses, and let the TypedDict describe what the rest of the code may then rely on. For provider payloads with nested models, coercion rules and good error messages, use the Pydantic models from that lesson; for a small internal shape, a few explicit checks are enough.",
    },
    {
      type: "code",
      language: "python",
      code: `"""TypedDict is erased at runtime: validate data where it enters."""

from typing import Any, NotRequired, TypedDict


class Observation(TypedDict):
    callsign: str
    frequency_khz: float
    signal_db: NotRequired[float]
    operator_note: str | None


class InvalidObservation(ValueError):
    pass


def parse_observation(raw: Any) -> Observation:
    if not isinstance(raw, dict):
        raise InvalidObservation("expected an object")
    unknown = raw.keys() - Observation.__required_keys__ - Observation.__optional_keys__
    if unknown:
        raise InvalidObservation(f"unknown keys: {sorted(unknown)}")
    missing = Observation.__required_keys__ - raw.keys()
    if missing:
        raise InvalidObservation(f"missing keys: {sorted(missing)}")
    callsign, freq, note = raw["callsign"], raw["frequency_khz"], raw["operator_note"]
    if not isinstance(callsign, str) or not callsign:
        raise InvalidObservation("callsign must be a non-empty string")
    if type(freq) not in (int, float) or freq <= 0:
        raise InvalidObservation("frequency_khz must be a positive number")
    if note is not None and not isinstance(note, str):
        raise InvalidObservation("operator_note must be a string or null")
    obs: Observation = {"callsign": callsign, "frequency_khz": float(freq), "operator_note": note}
    if "signal_db" in raw:
        db = raw["signal_db"]
        if type(db) not in (int, float):
            raise InvalidObservation("signal_db must be a number when present")
        obs["signal_db"] = float(db)
    return obs`,
      explanation:
        "parse_observation rejects unknown and missing keys, wrong types and present-but-null signal strengths, and leaves an absent signal_db absent instead of inventing a default.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

from boundary import InvalidObservation, Observation, parse_observation


def test_typeddict_is_a_plain_dict_at_runtime():
    obs: Observation = {"callsign": 42, "frequency_khz": "x"}  # type: ignore[typeddict-item]
    assert type(obs) is dict  # nothing checked it


def test_required_and_optional_keys_are_introspectable():
    assert Observation.__required_keys__ == {"callsign", "frequency_khz", "operator_note"}
    assert Observation.__optional_keys__ == {"signal_db"}


def test_indexing_an_absent_key_raises():
    obs = parse_observation({"callsign": "KK7QEA", "frequency_khz": 7074, "operator_note": None})
    with pytest.raises(KeyError):
        obs["signal_db"]
    assert obs.get("signal_db", -120.0) == -120.0


def test_absent_is_not_null():
    raw = {"callsign": "KK7QEA", "frequency_khz": 7074, "operator_note": None, "signal_db": None}
    with pytest.raises(InvalidObservation, match="signal_db"):
        parse_observation(raw)  # present-but-null is not the same as absent
    with pytest.raises(InvalidObservation, match="missing"):
        parse_observation({"callsign": "KK7QEA", "frequency_khz": 7074})


@pytest.mark.parametrize("raw", [
    [], {"callsign": "", "frequency_khz": 1, "operator_note": None},
    {"callsign": "A", "frequency_khz": True, "operator_note": None},
    {"callsign": "A", "frequency_khz": 1, "operator_note": 5},
    {"callsign": "A", "frequency_khz": 1, "operator_note": None, "band": "40m"},
])
def test_boundary_rejects(raw):
    with pytest.raises(InvalidObservation):
        parse_observation(raw)`,
      explanation:
        "The first test is the warning in code: a dict with the wrong types, annotated as an Observation, is still just a dict. The rest check the boundary: absent and null are rejected differently, and booleans are not frequencies.",
    },
    {
      type: "text",
      content:
        "15-MINUTE LAB: The Dispatch Manifest, a graded challenge in the Proving Grounds. Validate manifest entries from JSON into a TypedDict with a required nullable carrier and a possibly absent ETA. Hidden tests check that absent stays absent, that null isn't accepted where a key may only be absent, that every error names its field, and that summaries tell 'no ETAs at all' from 'an ETA of zero'.",
    },
    {
      type: "text",
      content:
        "3. Debrief. Decide, for each field, whether it may be absent, may be null, or both, and write that down with NotRequired, total=False, Required and | None. Read optional keys with .get() or an in check, and check None before use. mypy catches missing and unknown keys at construction, but not every unsafe read, and nothing at runtime: validate untrusted data at the boundary and let the type describe what comes after.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: When would you use TypedDict instead of a dataclass or a Pydantic model? When the data already is a dictionary and stays one, JSON passed through, keyword arguments, a legacy API, and you want static checking of its keys without converting it. It costs nothing at runtime and checks nothing at runtime. For untrusted input, validate first (Pydantic or explicit checks) and then treat the result as the TypedDict; for objects with behavior or invariants of their own, use a dataclass or a model.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Absent and null are different answers. Say which one each field allows, check it where data enters, and let the type describe only what has been checked.",
    },
  ],
  simulationId: "sim-dispatch-manifest",
  quizId: "quiz-dispatch-manifest",
  tags: ["typing", "typeddict", "validation", "json", "mypy"],
  published: true,
  version: 1,
});
