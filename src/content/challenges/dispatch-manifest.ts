import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Dispatch Manifest: TypedDict and Boundary Validation (issue 337): absent keys, null values and runtime checks where JSON enters. */
export const dispatchManifestChallenge = CodingChallengeSchema.parse({
  "id": "challenge-dispatch-manifest",
  "title": "The Dispatch Manifest: Absent Is Not Null",
  "description": "Validate manifest entries from JSON into a TypedDict, keeping absent keys absent, null values null, and every error naming its field.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "from typing import Any, NotRequired, TypedDict\n\n\nclass ManifestEntry(TypedDict):\n    manifest_id: str  # required, non-empty\n    crates: int  # required, an int of at least 0 (bool is not an int here)\n    carrier: str | None  # required key; None means \"not yet assigned\"\n    eta_minutes: NotRequired[int]  # may be absent; when present, an int of at least 0\n\n\nclass InvalidEntry(ValueError):\n    \"\"\"Raised for bad input. `field` names the offending key, or None when the\n    input isn't an object at all.\"\"\"\n\n    def __init__(self, field: str | None, message: str) -> None:\n        super().__init__(message)\n        self.field = field\n\n\ndef parse_entry(raw: Any) -> ManifestEntry:\n    \"\"\"Check raw, which came from JSON, and return a new ManifestEntry.\n\n    - raw must be a dict, else InvalidEntry(None, ...).\n    - An unknown key raises InvalidEntry(that key, ...); a missing required key\n      raises InvalidEntry(that key, ...).\n    - A wrong type or value raises InvalidEntry(that key, ...). eta_minutes\n      present with the value None is an error: absent and null differ.\n    - Return a new dict: changing it must not change raw. Leave eta_minutes\n      out of the result when it was absent from raw.\n    \"\"\"\n    pass\n\n\ndef total_eta(entries: list[ManifestEntry]) -> int | None:\n    \"\"\"The sum of eta_minutes over entries that have one, or None if none do.\"\"\"\n    pass\n\n\ndef unassigned(entries: list[ManifestEntry]) -> list[str]:\n    \"\"\"manifest_id of every entry whose carrier is None, in order.\"\"\"\n    pass\n",
  "instructions": "Implement parse_entry(raw), which checks one manifest entry from JSON and returns a new ManifestEntry: manifest_id a non-empty str; crates an int of at least 0 (bool excluded); carrier required, a str or None; eta_minutes may be absent, but when present must be an int of at least 0 (None is an error). Raise InvalidEntry(field, message) naming the unknown, missing or invalid key, or InvalidEntry(None, ...) if raw isn't a dict. Leave eta_minutes out of the result when raw has none. total_eta(entries) sums eta_minutes over entries that have one, or returns None if none do. unassigned(entries) lists the manifest_id of each entry whose carrier is None.",
  "expectedFunction": "parse_entry",
  "hints": [
    "ManifestEntry.__required_keys__ and __optional_keys__ list the keys for you at runtime.",
    "\"eta_minutes\" in raw and raw.get(\"eta_minutes\") is not None ask different questions. Only one of them is right here.",
    "type(x) is int rejects True; isinstance(x, int) does not.",
    "None and 0 are different answers: no ETAs at all is None, a zero ETA is 0."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "valid",
      "name": "Valid entries",
      "description": "Valid entries parse, including a null carrier and zero counts.",
      "visibility": "public",
      "testId": "dm_valid",
      "points": 10
    },
    {
      "id": "absent",
      "name": "Absent stays absent",
      "description": "No value is invented for an absent eta_minutes.",
      "visibility": "public",
      "testId": "dm_absent_stays_absent",
      "points": 15
    },
    {
      "id": "keys",
      "name": "Missing and unknown keys",
      "description": "Missing and unknown keys raise InvalidEntry naming the key; a non-object names none.",
      "visibility": "public",
      "testId": "dm_missing_and_unknown",
      "points": 15
    },
    {
      "id": "null",
      "name": "Null is not absent",
      "description": "A null eta_minutes is rejected, and a nullable carrier is still required.",
      "visibility": "hidden",
      "testId": "dm_null_is_not_absent",
      "points": 15
    },
    {
      "id": "types",
      "name": "Types",
      "description": "Wrong types and negative counts name their field; booleans aren't counts.",
      "visibility": "hidden",
      "testId": "dm_types",
      "points": 15
    },
    {
      "id": "copy",
      "name": "A new dict",
      "description": "The result is a new dict; changing it leaves the input alone.",
      "visibility": "hidden",
      "testId": "dm_copy",
      "points": 10
    },
    {
      "id": "summaries",
      "name": "Summaries",
      "description": "total_eta distinguishes no ETAs from a zero ETA; only None counts as unassigned.",
      "visibility": "hidden",
      "testId": "dm_summaries",
      "points": 20
    }
  ],
  "tags": [
    "typing",
    "typeddict",
    "validation",
    "service-contracts"
  ]
});
