import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Carved in Stone: Dataclasses and Value Objects (issue 338): a validated value object and an entity with identity. */
export const dataclassesAndValueObjectsChallenge = CodingChallengeSchema.parse({
  "id": "challenge-dataclasses-and-value-objects",
  "title": "Carved in Stone: Values and Records",
  "description": "Build a frozen, slotted value object that validates and normalizes itself, and an entity that keeps its identity and history through corrections.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "from dataclasses import dataclass\n\n\n@dataclass\nclass SignalReading:\n    \"\"\"A value object: equal when every field is equal, and never changed in place.\n\n    - Make it frozen and slotted.\n    - Validate in __post_init__ and raise ValueError for:\n      frequency_mhz not a number above 0; signal_db not a number from -200\n      to 50; receiver not a non-empty string; tags given as a single string.\n      A bool is not a number.\n    - Normalize: store frequency_mhz and signal_db as float, receiver\n      stripped and uppercased, and tags (any iterable of strings) as a tuple.\n    \"\"\"\n\n    frequency_mhz: float\n    signal_db: float\n    receiver: str\n    tags: tuple[str, ...] = ()\n\n\ndef with_signal(reading: SignalReading, signal_db: float) -> SignalReading:\n    \"\"\"A new reading with signal_db replaced and every other field kept.\n\n    The new value is validated like any other; the original is unchanged.\n    \"\"\"\n    pass\n\n\n@dataclass\nclass ObservationRecord:\n    \"\"\"A persisted entity: the same record when the id is the same.\n\n    - Compare and hash by id only.\n    - history starts empty and is never shared between records.\n    \"\"\"\n\n    id: int\n    reading: SignalReading\n    version: int = 1\n    history: list[SignalReading] | None = None\n\n\ndef apply_correction(record: ObservationRecord, signal_db: float) -> None:\n    \"\"\"Correct the record's signal in place.\n\n    Append the old reading to history, store the corrected reading, and add\n    1 to version. An invalid signal_db raises ValueError and changes nothing.\n    \"\"\"\n    pass\n",
  "instructions": "Make SignalReading a frozen, slotted dataclass that validates in __post_init__. Raise ValueError when frequency_mhz is not a number above 0, when signal_db is not a number from -200 to 50, or when receiver is not a non-empty string. Also raise it when tags is a single string. A bool is not a number. Normalize what is stored: frequency_mhz and signal_db as float, receiver stripped and uppercased, tags as a tuple. with_signal(reading, signal_db) returns a new, validated reading with only signal_db changed, leaving the original alone. ObservationRecord is an entity: two records are equal, and hash equal, when their ids are equal. Its history starts empty and is never shared between records. apply_correction(record, signal_db) appends the old reading to history, stores the corrected reading and adds 1 to version. An invalid signal_db raises ValueError and changes nothing.",
  "expectedFunction": "with_signal",
  "hints": [
    "A frozen dataclass can still set its own fields in __post_init__ with object.__setattr__(self, name, value).",
    "dataclasses.replace() builds a new instance through __init__, so __post_init__ validates it again.",
    "A list default needs field(default_factory=list); a mutable default object would be shared.",
    "For identity equality, use @dataclass(eq=False) and write __eq__ and __hash__ on id."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "equality",
      "name": "Equal by value",
      "description": "Two readings with the same fields are equal, hash equal and collapse in a set.",
      "visibility": "public",
      "testId": "dc_value_equality",
      "points": 10
    },
    {
      "id": "frozen",
      "name": "Frozen and slotted",
      "description": "Assigning a field raises FrozenInstanceError, and there is no per-instance __dict__.",
      "visibility": "public",
      "testId": "dc_frozen_and_slotted",
      "points": 10
    },
    {
      "id": "invariants",
      "name": "Rejects invalid readings",
      "description": "Bad frequencies, signals, receivers and a string for tags raise ValueError; the range ends are accepted.",
      "visibility": "public",
      "testId": "dc_invariants",
      "points": 15
    },
    {
      "id": "normalizes",
      "name": "Normalizes on creation",
      "description": "Numbers become floats, the receiver is stripped and uppercased, and tags become a tuple.",
      "visibility": "public",
      "testId": "dc_normalizes",
      "points": 15
    },
    {
      "id": "tags",
      "name": "Tags can't change",
      "description": "Changing the caller's list afterwards doesn't change the reading, which stays hashable.",
      "visibility": "public",
      "testId": "dc_tags_cannot_change",
      "points": 10
    },
    {
      "id": "replace",
      "name": "Replace validates",
      "description": "with_signal returns a new reading, leaves the original alone and rejects an invalid signal.",
      "visibility": "public",
      "testId": "dc_replace_validates",
      "points": 15
    },
    {
      "id": "identity",
      "name": "Records are equal by id",
      "description": "Records with the same id are equal at different versions; different ids are not.",
      "visibility": "hidden",
      "testId": "dc_entity_identity",
      "points": 10
    },
    {
      "id": "history",
      "name": "Corrections and history",
      "description": "Each record has its own history, versions increase, and a rejected correction changes nothing.",
      "visibility": "hidden",
      "testId": "dc_corrections_and_history",
      "points": 15
    }
  ],
  "tags": [
    "dataclasses",
    "domain-modeling",
    "immutability",
    "python"
  ]
});
