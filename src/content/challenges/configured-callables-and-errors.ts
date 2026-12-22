import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Tools of the Trade: Configured Callables and Exception Translation (issue 338): a configured provider adapter and narrow error translation. */
export const configuredCallablesAndErrorsChallenge = CodingChallengeSchema.parse({
  "id": "challenge-configured-callables-and-errors",
  "title": "Tools of the Trade: Configure Once, Translate Narrowly",
  "description": "Configure a provider adapter with functools.partial, translate only the failures you mean to with the cause attached, and answer clients without leaking internals.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import json\nfrom collections.abc import Callable\nfrom functools import partial\nfrom typing import Any\n\n# transport(url, *, timeout) returns the response body as bytes.\nTransport = Callable[..., bytes]\n\n\nclass ProviderError(Exception):\n    \"\"\"Base class for failures of the solar data provider.\"\"\"\n\n\nclass ProviderUnavailable(ProviderError):\n    \"\"\"The provider could not be reached in time.\"\"\"\n\n\nclass ProviderResponseInvalid(ProviderError):\n    \"\"\"The provider answered with something we cannot read.\"\"\"\n\n\ndef fetch_json(\n    transport: Transport, base_url: str, path: str, *, timeout: float = 2.0\n) -> dict[str, Any]:\n    \"\"\"Call transport(base_url + path, timeout=timeout) and return the JSON object.\n\n    Translate narrowly, and keep the cause with raise ... from:\n    - ConnectionError or TimeoutError from the transport: ProviderUnavailable.\n    - A body that is not valid JSON (JSONDecodeError, UnicodeDecodeError):\n      ProviderResponseInvalid. Valid JSON that is not an object (a list,\n      a number) is also ProviderResponseInvalid.\n    - Anything else, such as a TypeError from a bug, a ValueError raised by\n      the transport itself, KeyboardInterrupt or CancelledError, propagates\n      unchanged.\n    \"\"\"\n    pass\n\n\ndef configure(transport: Transport, base_url: str, *, timeout: float = 2.0) -> Callable[..., dict[str, Any]]:\n    \"\"\"Return fetch_json with transport, base_url and timeout already supplied.\n\n    configured(\"/kp\") fetches base_url + \"/kp\" with the configured timeout,\n    and configured(\"/kp\", timeout=0.5) overrides it for that call only.\n    \"\"\"\n    pass\n\n\ndef to_problem(error: BaseException, request_id: str) -> tuple[int, dict[str, str]]:\n    \"\"\"Map an error to a public (status, body) for the API response.\n\n    - ProviderUnavailable: 503, type \"provider-unavailable\".\n    - ProviderResponseInvalid: 502, type \"provider-response-invalid\".\n    - Any other error: 500, type \"internal-error\".\n    The body is {\"type\": ..., \"title\": <fixed text for the type>, \"request_id\": request_id}.\n    Never put the error's message or its cause in the body: hosts, file\n    paths and SQL belong in the server's logs, found by request_id.\n    \"\"\"\n    pass\n",
  "instructions": "fetch_json(transport, base_url, path, *, timeout=2.0) calls transport(base_url + path, timeout=timeout) and returns the decoded JSON object. Translate narrowly and chain with raise ... from. A ConnectionError or TimeoutError from the transport becomes ProviderUnavailable. A body that isn't valid JSON (JSONDecodeError or UnicodeDecodeError) becomes ProviderResponseInvalid, and so does valid JSON that isn't an object. Everything else propagates unchanged: a TypeError from a bug, a ValueError the transport raises itself, KeyboardInterrupt, CancelledError. configure(transport, base_url, *, timeout=2.0) returns fetch_json with those three supplied, using functools.partial: configured(\"/kp\") fetches with the configured timeout, and configured(\"/kp\", timeout=0.5) overrides it for that one call. to_problem(error, request_id) returns (status, body): 503 \"provider-unavailable\", 502 \"provider-response-invalid\", or 500 \"internal-error\" for anything else. The body is exactly {\"type\", \"title\", \"request_id\"}, with a fixed title per type, and never contains the error's message or its cause.",
  "expectedFunction": "fetch_json",
  "hints": [
    "Keep the transport call and json.loads in separate try blocks, so a ValueError from the transport isn't mistaken for bad JSON.",
    "raise New(...) from exc sets __cause__; raising inside except without from only sets __context__.",
    "A partial's keyword arguments can be overridden at call time: partial(f, timeout=2.0)(x, timeout=0.5) calls f(x, timeout=0.5).",
    "Log the full exception chain on the server with the request id; send the client only the type, title and request id."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "fetch",
      "name": "Fetches and parses",
      "description": "fetch_json calls the transport with the full URL and timeout and returns the object.",
      "visibility": "public",
      "testId": "cc_fetch_parses_json",
      "points": 10
    },
    {
      "id": "configure",
      "name": "Binds and overrides",
      "description": "Two configured fetchers keep their own settings, and a call-time timeout lasts one call.",
      "visibility": "public",
      "testId": "cc_configure_binds_and_overrides",
      "points": 15
    },
    {
      "id": "unavailable",
      "name": "Translates connection failures",
      "description": "ConnectionError and TimeoutError become ProviderUnavailable with the original as __cause__.",
      "visibility": "public",
      "testId": "cc_translates_unavailable",
      "points": 15
    },
    {
      "id": "invalid",
      "name": "Translates unreadable bodies",
      "description": "Invalid JSON, undecodable bytes and non-object JSON become ProviderResponseInvalid, with the decode error as cause.",
      "visibility": "public",
      "testId": "cc_translates_invalid_body",
      "points": 15
    },
    {
      "id": "bugs",
      "name": "Lets bugs through",
      "description": "TypeError, ValueError and KeyError from the transport, KeyboardInterrupt and CancelledError propagate as the same objects.",
      "visibility": "public",
      "testId": "cc_bugs_propagate_unchanged",
      "points": 15
    },
    {
      "id": "problems",
      "name": "Public problem responses",
      "description": "Each error maps to its status and type with a fixed title and the request id.",
      "visibility": "public",
      "testId": "cc_problem_responses",
      "points": 15
    },
    {
      "id": "internals",
      "name": "No internals in responses",
      "description": "Hosts, SQL and file paths from errors and their causes never reach the public body.",
      "visibility": "hidden",
      "testId": "cc_problem_hides_internals",
      "points": 15
    }
  ],
  "tags": [
    "functools",
    "exceptions",
    "error-handling",
    "api-design",
    "python"
  ]
});
