import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for An Incomplete Signal: Partial Results and Completeness Contracts (issue 324). */
export const reportWhatsMissingChallenge = CodingChallengeSchema.parse({
  "id": "challenge-report-whats-missing",
  "title": "Report What's Missing: A Completeness Contract",
  "description": "Assemble a report from async providers so that every expected source is present or missing with a reason, bugs and cancellation propagate, and an empty report is an error.",
  "difficulty": "advanced",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Report What's Missing: partial results with a completeness contract (issue 324).\n\nThe expected sources come from the report's contract, not from whichever\nproviders happen to be configured or to answer. Every expected source ends up\nin data or in missing, with a reason.\n\"\"\"\n\nimport asyncio\nfrom collections.abc import Awaitable, Callable, Mapping, Sequence\nfrom dataclasses import dataclass\n\n\nclass ProviderError(Exception):\n    \"\"\"An expected, recoverable failure reported by a provider.\"\"\"\n\n\nclass NoSourcesError(Exception):\n    \"\"\"The all-providers-failed policy: a report with no data is an error, not a result.\"\"\"\n\n    def __init__(self, missing: dict[str, str]) -> None:\n        super().__init__(f\"every expected source is missing: {missing}\")\n        self.missing = missing\n\n\n@dataclass(frozen=True)\nclass Reading:\n    value: object\n    as_of: float  # when the provider measured it, on the injected clock\n\n\n@dataclass\nclass Report:\n    data: dict[str, object]\n    missing: dict[str, str]  # \"not-configured\", \"timeout\", \"error\", \"invalid\", \"stale\" or \"deadline\"\n\n    @property\n    def complete(self) -> bool:\n        return not self.missing\n\n\nProvider = Callable[[], Awaitable[Reading]]\n\n\nasync def assemble(expected: Sequence[str], providers: Mapping[str, Provider], *,\n                   timeout: float, deadline: float, max_age: float,\n                   clock: Callable[[], float]) -> Report:\n    # TODO: validate (ValueError): expected is non-empty and unique; timeout and deadline\n    # are positive numbers; max_age is a number >= 0 (no bools).\n    # TODO: call each expected, configured provider once, concurrently, each under its own\n    # timeout, all under one overall deadline. Never call a provider that isn't expected.\n    # Reasons: \"not-configured\", \"timeout\", \"error\" (ProviderError or ConnectionError),\n    # \"invalid\" (not a Reading), \"stale\" (older than max_age by clock()), \"deadline\".\n    # Any other exception is a bug: let it propagate and cancel the calls still running.\n    # Don't swallow cancellation. If no data at all, raise NoSourcesError(missing).\n    raise NotImplementedError\n",
  "instructions": "Implement async assemble(expected, providers, *, timeout, deadline, max_age, clock) returning a Report. Raise ValueError if expected is empty or has duplicates, if timeout or deadline isn't a positive number, or if max_age isn't a number of at least 0 (bools are not numbers here). Call each expected source that has a provider exactly once, concurrently; never call a provider that isn't expected. Each call has its own timeout, and all of them share one overall deadline. Every expected source ends up in data (its Reading's value) or in missing with a reason: not-configured (no provider), timeout, error (ProviderError or ConnectionError), invalid (the result isn't a Reading), stale (clock() minus its as_of is more than max_age, judged when it arrives) or deadline (still running when the deadline passed; cancel it). Both dicts follow the order of expected. Any other exception is a bug: let it propagate and cancel the calls still running. Cancelling assemble cancels every call. If data would be empty, raise NoSourcesError(missing).",
  "expectedFunction": "assemble",
  "hints": [
    "asyncio.wait(tasks, timeout=deadline, return_when=asyncio.FIRST_EXCEPTION) stops at the deadline or the first bug, whichever comes first.",
    "Catch only TimeoutError, ProviderError and ConnectionError inside each call; anything else should escape.",
    "Cancel and await the remaining tasks in a finally block, so every way out cleans up."
  ],
  "timeLimitSeconds": 15,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "complete",
      "name": "Everything answers",
      "description": "A complete report in contract order, every provider awaited once.",
      "visibility": "public",
      "testId": "rw_complete",
      "points": 10
    },
    {
      "id": "expected",
      "name": "Expected, not configured",
      "description": "A missing provider is reported; an unexpected one is never called.",
      "visibility": "public",
      "testId": "rw_expected_not_configured",
      "points": 10
    },
    {
      "id": "failures",
      "name": "Timeouts and errors",
      "description": "A hang is a timeout, refusals are errors, and the hung call is cancelled.",
      "visibility": "public",
      "testId": "rw_timeout_and_errors",
      "points": 10
    },
    {
      "id": "all-failed",
      "name": "Nothing answers",
      "description": "No data raises NoSourcesError with every reason.",
      "visibility": "public",
      "testId": "rw_all_failed",
      "points": 10
    },
    {
      "id": "freshness",
      "name": "Stale and invalid",
      "description": "Freshness is judged on arrival; the wrong shape is invalid.",
      "visibility": "hidden",
      "testId": "rw_stale_and_invalid",
      "points": 15
    },
    {
      "id": "deadline",
      "name": "Overall deadline",
      "description": "The deadline bounds the report and cancels what's still running.",
      "visibility": "hidden",
      "testId": "rw_deadline",
      "points": 15
    },
    {
      "id": "bugs",
      "name": "Bugs propagate",
      "description": "A bug stops the report at once and cancels the other calls.",
      "visibility": "hidden",
      "testId": "rw_bugs_propagate",
      "points": 10
    },
    {
      "id": "cancellation",
      "name": "Cancellation",
      "description": "Cancelling the report cancels its calls.",
      "visibility": "hidden",
      "testId": "rw_cancellation",
      "points": 10
    },
    {
      "id": "validation",
      "name": "Refused arguments",
      "description": "Bad sources and limits are refused.",
      "visibility": "hidden",
      "testId": "rw_validation",
      "points": 10
    }
  ],
  "tags": [
    "partial-results",
    "completeness",
    "asyncio",
    "mocking",
    "graceful-degradation"
  ]
});
