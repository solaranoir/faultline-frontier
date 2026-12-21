import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Hold Your Horses: Concurrency Limits (issue 325): a shared, exception-safe limit. */
export const concurrencyLimitsChallenge = CodingChallengeSchema.parse({
  "id": "challenge-concurrency-limits",
  "title": "Hold Your Horses: A Shared Concurrency Limit",
  "description": "Let only a fixed number of operations run at once, count who is running and who is waiting, and give every permit back after success, failure or cancellation.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import asyncio\nfrom collections.abc import Awaitable, Callable\nfrom typing import Any\n\n\nclass ConcurrencyLimit:\n    \"\"\"Let at most `limit` operations run at once; the rest wait their turn.\n\n    One instance is shared by every caller that uses the same dependency.\n    \"\"\"\n\n    def __init__(self, limit: int) -> None:\n        \"\"\"Raise ValueError if limit < 1.\n\n        Set up one asyncio.Semaphore(limit) and three counters, all 0:\n        - active:  operations running now (holding a permit);\n        - waiting: operations queued for a permit;\n        - peak:    the highest value active has reached.\n        \"\"\"\n        pass\n\n    async def run(self, operation: Callable[[], Awaitable[Any]]) -> Any:\n        \"\"\"Wait for a permit, run operation(), and return its result.\n\n        Count the call in `waiting` while it queues and in `active` (and\n        `peak`) while it runs. Whatever happens (success, an exception, or\n        cancellation while queued or while running), the counters must\n        come back down and the permit must be released. Exceptions and\n        cancellation reach the caller unchanged.\n        \"\"\"\n        pass\n",
  "instructions": "Implement ConcurrencyLimit(limit). The constructor raises ValueError if limit is below 1, creates one asyncio.Semaphore(limit), and sets three counters to 0: active (operations running now), waiting (operations queued for a permit) and peak (the highest value active has reached). run(operation) waits for a permit, runs operation(), and returns its result. Count the call in waiting while it queues and in active (and peak) while it runs. Whatever happens (success, an exception, or cancellation while queued or while running), the counters must come back down and the permit must be released, and the exception or cancellation must reach the caller unchanged. Do not change the signatures.",
  "expectedFunction": "ConcurrencyLimit",
  "hints": [
    "async with self._semaphore: releases the permit however the block exits.",
    "Decrement waiting in a finally around the acquire, so a waiter cancelled in the queue still leaves it.",
    "Put active -= 1 in a finally, too: active += 1 before the operation, active -= 1 however it ends."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "validated",
      "name": "The limit is validated",
      "description": "A limit of 0 or below raises ValueError.",
      "visibility": "public",
      "testId": "concurrency_limit_validated",
      "points": 10
    },
    {
      "id": "result",
      "name": "Returns the result",
      "description": "run() returns the operation's result and leaves every counter at rest.",
      "visibility": "public",
      "testId": "concurrency_limit_returns_result",
      "points": 10
    },
    {
      "id": "limit",
      "name": "Never more than the limit",
      "description": "With a limit of 2 and five held operations, exactly two run and three wait; freeing one lets exactly one more in.",
      "visibility": "public",
      "testId": "concurrency_limit_never_exceeded",
      "points": 25
    },
    {
      "id": "failure",
      "name": "Released after failure",
      "description": "An operation that raises gives its permit back: with a limit of 1, the next one still runs.",
      "visibility": "public",
      "testId": "concurrency_limit_released_after_failure",
      "points": 20
    },
    {
      "id": "cancel",
      "name": "Released after cancellation",
      "description": "Cancelling a running operation gives its permit back.",
      "visibility": "public",
      "testId": "concurrency_limit_released_after_cancellation",
      "points": 20
    },
    {
      "id": "queued",
      "name": "Cancelled while waiting",
      "description": "A waiter cancelled in the queue leaves it, never runs, and takes no permit.",
      "visibility": "hidden",
      "testId": "concurrency_limit_cancelled_while_waiting",
      "points": 15
    }
  ],
  "tags": [
    "concurrency",
    "semaphore",
    "asyncio",
    "cancellation",
    "pytest"
  ]
});
