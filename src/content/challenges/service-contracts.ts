import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Terms of the Treaty: Service Contracts and Compatibility (issue 338): a tolerant reader that is strict about what it uses, and breaking-change detection. */
export const serviceContractsChallenge = CodingChallengeSchema.parse({
  "id": "challenge-service-contracts",
  "title": "Terms of the Treaty: Read Tolerantly, Fail Clearly",
  "description": "Read a provider's response without breaking on new fields or silently coercing bad ones, and decide which schema changes break a consumer.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "from collections.abc import Iterable, Mapping\nfrom dataclasses import dataclass\nfrom datetime import datetime\nfrom typing import Any\n\n\n@dataclass(frozen=True)\nclass SolarReading:\n    timestamp: datetime  # timezone-aware\n    kp_index: float  # planetary K index, 0 to 9\n    speed_km_s: float | None  # solar wind speed in km/s; optional\n\n\nclass ContractViolation(ValueError):\n    def __init__(self, problems: list[str]):\n        super().__init__(\"; \".join(problems))\n        self.problems = problems  # each starts with the field name and a colon\n\n\ndef read_reading(payload: Mapping[str, Any]) -> SolarReading:\n    \"\"\"Read one provider response as a tolerant reader that is strict about what it uses.\n\n    - Ignore fields you don't use: the provider may add fields at any time.\n    - timestamp (required): an ISO 8601 string with a UTC offset, such as\n      \"2026-10-19T12:00:00Z\". A number, or a time without an offset, is a problem.\n    - kp_index (required): an int or float from 0 to 9. A string such as \"4.0\"\n      or a bool is a problem: don't coerce.\n    - speed_km_s (optional, may be missing or None): if present, a number >= 0.\n    Collect every problem, each as \"<field>: <reason>\", in the order\n    timestamp, kp_index, speed_km_s, and raise ContractViolation(problems).\n    \"\"\"\n    pass\n\n\n@dataclass(frozen=True)\nclass FieldSpec:\n    type: str  # \"string\", \"number\" or \"timestamp\"\n    required: bool\n    unit: str | None = None\n\n\ndef breaking_changes(\n    old: Mapping[str, FieldSpec], new: Mapping[str, FieldSpec], used: Iterable[str]\n) -> list[str]:\n    \"\"\"Changes from old to new that break a tolerant consumer of these fields.\n\n    Only fields in used matter, checked in sorted order. For each, report:\n    - \"<field>: removed\" if new no longer has it; otherwise, in this order,\n    - \"<field>: type <old> -> <new>\" if its type changed,\n    - \"<field>: unit <old> -> <new>\" if its unit changed,\n    - \"<field>: no longer required\" if it was required and now is not.\n    Added fields and changes to unused fields are not breaking.\n    \"\"\"\n    pass\n",
  "instructions": "The challenge runner has no Pydantic, so write the reader by hand. read_reading(payload) returns a SolarReading. It ignores unknown fields, but is strict about the three it uses. timestamp is required: an ISO 8601 string with a UTC offset, parsed to an aware datetime. kp_index is required: an int or float from 0 to 9, stored as float; a string such as \"4.0\" or a bool is a problem, not something to coerce. speed_km_s is optional and may be missing or None: if present, a number of at least 0. Collect every problem as \"<field>: <reason>\", in the order timestamp, kp_index, speed_km_s, and raise ContractViolation(problems). breaking_changes(old, new, used) compares two schemas, each a mapping from field name to FieldSpec(type, required, unit). For each field in used, in sorted order, it reports \"<field>: removed\". If the field is still there, it reports, in order, \"<field>: type <old> -> <new>\", \"<field>: unit <old> -> <new>\" and \"<field>: no longer required\". Added fields and changes to fields the consumer doesn't use are not breaking.",
  "expectedFunction": "read_reading",
  "hints": [
    "bool is a subclass of int in Python: check isinstance(value, bool) before accepting a number.",
    "datetime.fromisoformat accepts a trailing Z on Python 3.11 and later. utcoffset() is None for a time without an offset.",
    "Append problems to a list as you go and raise once at the end, so the caller sees all of them.",
    "In breaking_changes, loop over sorted(used), not over the schemas' keys."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "current",
      "name": "Reads today's response",
      "description": "A valid payload becomes a SolarReading with an aware timestamp and float values.",
      "visibility": "public",
      "testId": "ct_reads_current_payload",
      "points": 10
    },
    {
      "id": "additions",
      "name": "Tolerates additions",
      "description": "New fields are ignored, and a missing or null speed_km_s is None.",
      "visibility": "public",
      "testId": "ct_tolerates_additions",
      "points": 15
    },
    {
      "id": "renamed",
      "name": "Rejects a renamed field",
      "description": "kp_index renamed to kp is reported as a kp_index problem.",
      "visibility": "public",
      "testId": "ct_rejects_renamed_field",
      "points": 15
    },
    {
      "id": "coercion",
      "name": "No silent coercion",
      "description": "Strings, bools, numeric timestamps and times without an offset are problems, not values to convert.",
      "visibility": "public",
      "testId": "ct_no_silent_coercion",
      "points": 15
    },
    {
      "id": "range",
      "name": "Checks the meaning",
      "description": "kp_index outside 0 to 9 and a negative speed are problems; 0 and 9 are accepted.",
      "visibility": "public",
      "testId": "ct_semantic_range",
      "points": 10
    },
    {
      "id": "every",
      "name": "Reports every problem",
      "description": "A payload with three bad fields reports all three, in order.",
      "visibility": "public",
      "testId": "ct_reports_every_problem",
      "points": 10
    },
    {
      "id": "breaking",
      "name": "Finds breaking changes",
      "description": "Removed, retyped, rescaled and loosened fields that the consumer uses are reported in order.",
      "visibility": "public",
      "testId": "ct_breaking_changes",
      "points": 15
    },
    {
      "id": "safe",
      "name": "Ignores safe changes",
      "description": "Added fields, removed unused fields and changes to unused fields are not breaking.",
      "visibility": "hidden",
      "testId": "ct_unused_and_additive_changes_are_safe",
      "points": 10
    }
  ],
  "tags": [
    "contract-testing",
    "validation",
    "compatibility",
    "api-design"
  ]
});
