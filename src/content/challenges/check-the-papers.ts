import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Terms of Entry: Annotated, Runtime Validation, and API Boundaries (issue 343). */
export const checkThePapersChallenge = CodingChallengeSchema.parse({
  "id": "challenge-check-the-papers",
  "title": "Check the Papers: Validation from Annotated",
  "description": "Read Annotated metadata with the standard library and turn it into strict query-parameter validation, 422-style responses and an OpenAPI-style description, testing both sides of every boundary.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Check the Papers: validate query parameters from Annotated metadata, without a framework.\n\nContract:\n\nMetadata: Range(ge=None, le=None) (inclusive; ValueError if ge > le), Length(min=0,\nmax=None) (ValueError unless 0 <= min <= max), Pattern(regex) (the whole value must\nmatch) and Doc(text) (documentation only). Any other metadata is ignored.\n\nparse(func, raw): raw maps parameter names to text, as a query string would.\n    Read func's annotations with get_type_hints(func, include_extras=True). A parameter\n    is int, float, str or bool, optionally wrapped in Annotated with metadata; an\n    unannotated one is str. Any other type raises TypeError.\n    Convert text strictly: int matches [+-]?digits; float must be finite; bool is\n    exactly \"true\" or \"false\"; str is unchanged. On failure the error type is\n    int_parsing, float_parsing or bool_parsing, and no constraint is checked.\n    Then apply every Range, Length and Pattern: greater_than_equal, less_than_equal,\n    too_short, too_long, pattern_mismatch.\n    An absent parameter takes its default (defaults are not validated) or is missing.\n    A raw name func doesn't have is extra_forbidden.\n    Return {name: value} in parameter order, or raise BoundaryError whose .errors lists\n    every problem as {\"loc\": name, \"type\": ..., \"input\": text or None}: parameters in\n    order, then extras sorted by name.\ncall(func, raw): {\"status\": 200, \"body\": func(**arguments)}, or {\"status\": 422,\n    \"body\": {\"detail\": errors}}. Exceptions raised by func itself propagate.\ndescribe(func): one dict per parameter: name, type (integer, number, string, boolean),\n    required, and when present default, minimum, maximum, minLength, maxLength,\n    pattern and description.\n\"\"\"\n\nimport inspect\nimport math\nimport re\nfrom collections.abc import Callable, Mapping\nfrom dataclasses import dataclass\nfrom typing import Annotated, Any, get_args, get_origin, get_type_hints\n\n\n@dataclass(frozen=True)\nclass Range:\n    ge: float | None = None\n    le: float | None = None\n\n\n@dataclass(frozen=True)\nclass Length:\n    min: int = 0\n    max: int | None = None\n\n\n@dataclass(frozen=True)\nclass Pattern:\n    regex: str\n\n\n@dataclass(frozen=True)\nclass Doc:\n    text: str\n\n\nclass BoundaryError(Exception):\n    def __init__(self, errors: list[dict]) -> None:\n        super().__init__(f\"{len(errors)} invalid parameter(s)\")\n        self.errors = errors\n\n\ndef parse(func: Callable, raw: Mapping[str, str]) -> dict:\n    raise NotImplementedError\n\n\ndef call(func: Callable, raw: Mapping[str, str]) -> dict:\n    raise NotImplementedError\n\n\ndef describe(func: Callable) -> list[dict]:\n    raise NotImplementedError\n",
  "instructions": "Implement parse(func, raw), call(func, raw) and describe(func), and validate Range and Length in their constructors, to the contract in the starter's docstring. Read annotations with get_type_hints(func, include_extras=True). Parameters are int, float, str or bool, optionally in Annotated; unannotated ones are str; anything else raises TypeError. Convert text strictly (int must match [+-]?digits, float must be finite, bool is exactly true or false), then apply every Range, Length and Pattern (whole-value match). Absent parameters take their default, which isn't validated, or are missing; unknown names are extra_forbidden. Raise BoundaryError with every error as {loc, type, input}: parameters in order, then extras sorted. call returns status 200 with func's result or 422 with the errors; exceptions from func propagate. describe returns one dict per parameter with name, type, required and whichever of default, minimum, maximum, minLength, maxLength, pattern and description apply.",
  "expectedFunction": "parse",
  "hints": [
    "get_origin(hint) is Annotated tells you there is metadata; get_args gives the base type first.",
    "Don't check constraints on a value that failed to convert, and don't stop at the first problem.",
    "Ignore metadata you don't recognise: other consumers may need it."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "conversion",
      "name": "Strict conversion",
      "description": "Integers, floats and booleans convert strictly, with the right error for each failure.",
      "visibility": "public",
      "testId": "te_conversion",
      "points": 15
    },
    {
      "id": "boundaries",
      "name": "Both sides of each bound",
      "description": "Inclusive ranges, lengths and full-match patterns accept and reject at the edges.",
      "visibility": "public",
      "testId": "te_boundaries",
      "points": 15
    },
    {
      "id": "defaults",
      "name": "Defaults and missing values",
      "description": "Defaults fill in unvalidated; required parameters are reported missing.",
      "visibility": "public",
      "testId": "te_defaults",
      "points": 10
    },
    {
      "id": "response",
      "name": "Responses",
      "description": "422 bodies list the errors; handler bugs are not turned into 422s.",
      "visibility": "public",
      "testId": "te_response",
      "points": 10
    },
    {
      "id": "collected",
      "name": "Every error, in order",
      "description": "All problems are reported together, parameters first, then sorted extras.",
      "visibility": "hidden",
      "testId": "te_errors_collected",
      "points": 15
    },
    {
      "id": "metadata",
      "name": "Metadata consumers",
      "description": "Unknown metadata is ignored, plain and unannotated parameters work, nested Annotated flattens.",
      "visibility": "hidden",
      "testId": "te_metadata_consumers",
      "points": 15
    },
    {
      "id": "describe",
      "name": "Description",
      "description": "The OpenAPI-style description comes from the same metadata.",
      "visibility": "hidden",
      "testId": "te_describe",
      "points": 10
    },
    {
      "id": "validation",
      "name": "Metadata validation",
      "description": "Impossible ranges and lengths, and unsupported types, are refused.",
      "visibility": "hidden",
      "testId": "te_validation",
      "points": 10
    }
  ],
  "tags": [
    "typing",
    "annotated",
    "validation",
    "api-boundaries",
    "python"
  ]
});
