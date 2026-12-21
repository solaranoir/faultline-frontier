import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Out of Time: Racing the Deadline (issue 325): one shared deadline. */
export const requestDeadlinesChallenge = CodingChallengeSchema.parse({
  "id": "challenge-request-deadlines",
  "title": "Racing the Deadline: One Budget for the Whole Request",
  "description": "Build a monotonic deadline, give every call only the budget that is left, and stop retrying when the time is gone.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import asyncio\nimport time\nfrom collections.abc import Awaitable, Callable\nfrom typing import Any\n\nRETRYABLE = (ConnectionError, TimeoutError)\n\n\nclass Deadline:\n    \"\"\"An absolute cutoff for one request, measured on a monotonic clock.\"\"\"\n\n    def __init__(self, budget: float, *, clock: Callable[[], float] = time.monotonic) -> None:\n        \"\"\"Start the budget now: the cutoff is clock() + budget, recorded once.\n\n        budget is in seconds. Raise ValueError if it is not greater than 0.\n        Keep clock: remaining() must read the same clock.\n        \"\"\"\n        pass\n\n    def remaining(self) -> float:\n        \"\"\"Seconds left before the cutoff. Never negative.\"\"\"\n        pass\n\n    def expired(self) -> bool:\n        \"\"\"True once no time is left.\"\"\"\n        pass\n\n\nasync def call_within(\n    deadline: Deadline,\n    operation: Callable[[], Awaitable[Any]],\n    *,\n    timeout: float,\n) -> Any:\n    \"\"\"Await operation() for at most min(timeout, deadline.remaining()) seconds.\n\n    - If the deadline has already expired, raise TimeoutError without\n      calling operation().\n    - If time runs out, operation() is cancelled and TimeoutError reaches\n      the caller.\n    - Any other exception, and the caller's own cancellation, propagate\n      unchanged.\n    \"\"\"\n    pass\n\n\nasync def retry_within(\n    deadline: Deadline,\n    operation: Callable[[], Awaitable[Any]],\n    *,\n    attempts: int,\n    timeout: float,\n) -> Any:\n    \"\"\"Call operation() through call_within(), retrying RETRYABLE failures.\n\n    - attempts is the total number of calls; raise ValueError if it is < 1.\n    - Never start an attempt once the deadline has expired: raise\n      TimeoutError instead.\n    - When attempts run out, re-raise the last failure.\n    - Any other exception, and cancellation, propagate at once.\n    \"\"\"\n    pass\n",
  "instructions": "Implement three pieces. Deadline(budget, *, clock=time.monotonic) records its cutoff once, as clock() + budget, and raises ValueError if budget is not greater than 0. remaining() returns the seconds left and is never negative; expired() is True once nothing is left. call_within(deadline, operation, *, timeout) awaits operation() for at most min(timeout, deadline.remaining()) seconds: if the deadline has already expired it raises TimeoutError without calling operation(); if time runs out, operation() is cancelled and TimeoutError reaches the caller; every other exception, and the caller's own cancellation, propagate unchanged. retry_within(deadline, operation, *, attempts, timeout) calls operation() through call_within(), retrying ConnectionError and TimeoutError: attempts is the total number of calls (ValueError if it is below 1), no attempt starts once the deadline has expired (raise TimeoutError instead), exhaustion re-raises the last failure, and any other exception or cancellation propagates at once. Do not change the signatures.",
  "expectedFunction": "retry_within",
  "hints": [
    "Store the cutoff, not the budget: remaining() is max(0.0, cutoff - clock()).",
    "asyncio.timeout(seconds) cancels the work inside it and raises TimeoutError when the time runs out.",
    "Check deadline.expired() before every attempt, including the first, and catch only the retryable errors."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "shrinks",
      "name": "The budget shrinks",
      "description": "With a fake clock, a 2-second deadline has 1.1 s left after 900 ms and 0.15 s after 1,850 ms.",
      "visibility": "public",
      "testId": "deadline_remaining_shrinks",
      "points": 10
    },
    {
      "id": "expires",
      "name": "Expires, never negative",
      "description": "At and after the cutoff, remaining() is 0 and expired() is True; a budget of 0 or less raises ValueError.",
      "visibility": "public",
      "testId": "deadline_expires_and_never_goes_negative",
      "points": 10
    },
    {
      "id": "smaller",
      "name": "The smaller limit wins",
      "description": "A stuck call stops after 50 ms whether the deadline or the per-call timeout is the smaller limit, and is cancelled.",
      "visibility": "public",
      "testId": "call_within_uses_smaller_limit",
      "points": 20
    },
    {
      "id": "expired",
      "name": "No call after expiry",
      "description": "An expired deadline raises TimeoutError without calling the operation.",
      "visibility": "public",
      "testId": "call_within_expired_does_not_start",
      "points": 15
    },
    {
      "id": "budget",
      "name": "Retries stop at the deadline",
      "description": "Attempts that each use 400 ms of a 1-second budget stop after three calls, with TimeoutError.",
      "visibility": "public",
      "testId": "retry_within_stops_at_deadline",
      "points": 20
    },
    {
      "id": "transient",
      "name": "Only transient failures retry",
      "description": "ConnectionError and TimeoutError are retried; a ValueError is not; exhaustion re-raises the last failure; attempts below 1 raise ValueError.",
      "visibility": "public",
      "testId": "retry_within_retries_only_transient",
      "points": 15
    },
    {
      "id": "cancel",
      "name": "Caller cancellation",
      "description": "Cancelling the caller propagates after one call and is never retried.",
      "visibility": "hidden",
      "testId": "retry_within_caller_cancellation",
      "points": 10
    }
  ],
  "tags": [
    "deadlines",
    "timeouts",
    "cancellation",
    "retries",
    "asyncio"
  ]
});
