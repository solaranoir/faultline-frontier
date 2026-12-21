import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Silent Relay (issue 287): a bounded retry with backoff. */
export const silentRelayChallenge = CodingChallengeSchema.parse({
  "id": "challenge-silent-relay",
  "title": "The Silent Relay: A Bounded Retry",
  "description": "Check a dependency's health, retrying only transient failures with capped exponential backoff and jitter, and give a definite answer when attempts run out.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import asyncio\nimport random\nfrom collections.abc import Awaitable, Callable\n\nRETRYABLE = (ConnectionError, TimeoutError)\n\n\nasync def check_with_retry(\n    check: Callable[[], Awaitable[bool]],\n    *,\n    max_attempts: int = 3,\n    base_delay: float = 0.1,\n    max_delay: float = 2.0,\n    sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,\n    jitter: Callable[[], float] = random.random,\n) -> bool:\n    \"\"\"Ask check() whether a dependency is healthy, retrying transient failures.\n\n    - max_attempts is the total number of calls, including the first.\n    - check() returns True or False: that is the answer; return it at once.\n    - A RETRYABLE error: wait, then try again. Before retry n (n = 0 for\n      the first retry) await sleep(jitter() * min(max_delay, base_delay * 2**n)).\n    - When attempts run out, return False. Never sleep after the last attempt.\n    - Any other exception goes straight to the caller: no retry, no sleep.\n    - Invalid settings raise ValueError before check() is called:\n      max_attempts < 1, base_delay < 0, or max_delay < base_delay.\n    \"\"\"\n    pass\n",
  "instructions": "Implement the async function check_with_retry(check, *, max_attempts, base_delay, max_delay, sleep, jitter). check() is an async function that returns True (healthy) or False (unhealthy). max_attempts is the total number of calls, including the first. When check() returns True or False, return that answer at once: an unhealthy answer is not retried. When it raises one of RETRYABLE (ConnectionError, TimeoutError), wait and try again: before retry n, counting the first retry as 0, await sleep(jitter() * min(max_delay, base_delay * 2**n)). The delay must stay at max_delay however large n gets. When attempts run out, return False, and never sleep after the last attempt. Any other exception, including cancellation, goes straight to the caller with no retry and no sleep. Raise ValueError before calling check() if max_attempts < 1, base_delay < 0, or max_delay < base_delay. sleep and jitter are passed in so tests can control time and randomness. Do not change the signature.",
  "expectedFunction": "check_with_retry",
  "hints": [
    "Loop over range(max_attempts) and return from inside the try as soon as check() answers.",
    "Catch only RETRYABLE. On the last attempt, return False instead of sleeping.",
    "2**n for a very large n is too big to turn into a float. Limit the exponent, for example 2.0 ** min(n, 1000), before taking the min with max_delay."
  ],
  "timeLimitSeconds": 5,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "recovers",
      "name": "Recovers after two failures",
      "description": "ConnectionError, TimeoutError, then True: three calls, waits of 0.1 and 0.2 seconds, result True.",
      "visibility": "public",
      "testId": "relay_recovers_after_two_failures",
      "points": 20
    },
    {
      "id": "unhealthy",
      "name": "An unhealthy answer isn't retried",
      "description": "check() returns False: one call, no wait, result False.",
      "visibility": "public",
      "testId": "relay_unhealthy_answer_not_retried",
      "points": 15
    },
    {
      "id": "exhausted",
      "name": "Exhaustion returns False",
      "description": "Every call fails: four calls, three waits, result False.",
      "visibility": "public",
      "testId": "relay_exhaustion_returns_false",
      "points": 15
    },
    {
      "id": "bug",
      "name": "Bugs aren't retried",
      "description": "A ValueError from check() reaches the caller after one call.",
      "visibility": "public",
      "testId": "relay_bug_not_retried",
      "points": 15
    },
    {
      "id": "invalid",
      "name": "Invalid settings",
      "description": "max_attempts 0, a negative base_delay, or max_delay below base_delay raise ValueError without calling check().",
      "visibility": "public",
      "testId": "relay_invalid_arguments",
      "points": 10
    },
    {
      "id": "capped",
      "name": "Capped, jittered and cancellable",
      "description": "Delays follow jitter * min(max_delay, base_delay * 2**n), stay at the cap through 1,200 attempts, and cancellation is never retried.",
      "visibility": "hidden",
      "testId": "relay_delays_capped_with_jitter",
      "points": 25
    }
  ],
  "tags": [
    "retries",
    "backoff",
    "jitter",
    "asyncio"
  ]
});
