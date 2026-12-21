import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for the capstone, When Everything Works Until It Doesn't (issue 287). Optional, like the warm-up it replaced, so earlier completions stand. */
export const recoveryCoordinatorChallenge = CodingChallengeSchema.parse({
  "id": "challenge-recovery-coordinator",
  "title": "When Everything Works Until It Doesn't: The Recovery Coordinator",
  "description": "Build the coordinator that decides whether the fort is ready: bounded retries for each dependency, every dependency checked at once in a TaskGroup, bugs surfaced and cancellation respected.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import asyncio\nfrom collections.abc import Awaitable, Callable\nfrom typing import Protocol\n\nRETRYABLE = (ConnectionError, TimeoutError)\nSleep = Callable[[float], Awaitable[None]]\n\n\nclass HealthChecker(Protocol):\n    async def check_health(self) -> bool: ...\n\n\nasync def check_with_retry(\n    service: HealthChecker,\n    *,\n    max_attempts: int = 3,\n    base_delay: float = 0.1,\n    max_delay: float = 1.0,\n    sleep: Sleep = asyncio.sleep,\n) -> bool:\n    \"\"\"Ask one service, retrying RETRYABLE errors with capped backoff.\n\n    - True or False from check_health() is the answer: return it at once.\n    - Before retry n (n = 0 first) await sleep(min(max_delay, base_delay * 2**n)).\n    - When attempts run out, return False; never sleep after the last attempt.\n    - Any other exception, and cancellation, propagates.\n    \"\"\"\n    # TODO: Retry transient ConnectionError and TimeoutError with bounded backoff.\n    raise NotImplementedError\n\n\nasync def check_all(\n    services: dict[str, HealthChecker],\n    *,\n    max_attempts: int = 3,\n    base_delay: float = 0.1,\n    max_delay: float = 1.0,\n    sleep: Sleep = asyncio.sleep,\n) -> dict[str, bool]:\n    \"\"\"Check every service at once with check_with_retry, in a TaskGroup.\n\n    Return {name: healthy}. An unexpected exception cancels the other checks\n    and reaches the caller in an ExceptionGroup; cancellation propagates.\n    \"\"\"\n    # TODO: Use asyncio.TaskGroup for concurrent checks.\n    raise NotImplementedError\n",
  "instructions": "Implement check_with_retry(service, *, max_attempts, base_delay, max_delay, sleep) and check_all(services, *, max_attempts, base_delay, max_delay, sleep). A service is any HealthChecker: an object with async check_health() returning True or False. check_with_retry returns that answer at once; retries only ConnectionError and TimeoutError, awaiting sleep(min(max_delay, base_delay * 2**n)) before retry n (the first retry is n = 0); returns False when its attempts run out, with no sleep after the last attempt; and lets every other exception, including cancellation, propagate. check_all runs check_with_retry for every service at once in an asyncio.TaskGroup, passing the settings and sleep through, and returns {name: healthy}. An unexpected exception must cancel the other checks, even one waiting out a backoff, and reach the caller in an ExceptionGroup; cancelling check_all cancels every check, and a cancelled check is never retried. This lab is optional. Do not change the signatures.",
  "expectedFunction": "check_all",
  "hints": [
    "This combines The Silent Relay's retry loop with The Fractured Watch's TaskGroup. Here exhaustion returns False, and there is no jitter.",
    "Put the retry inside each task: group.create_task(check_with_retry(service, ...)).",
    "Catch only RETRYABLE in the retry loop. CancelledError is a BaseException, so it passes through untouched."
  ],
  "timeLimitSeconds": 5,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "retry",
      "name": "One service, retried",
      "description": "Two transient failures then True: three calls and waits of 0.1 and 0.2 s. Always failing: False after four calls. Unhealthy: False after one call.",
      "visibility": "public",
      "testId": "coordinator_retry_one_service",
      "points": 20
    },
    {
      "id": "report",
      "name": "A full report",
      "description": "Healthy, recovering, never answering and unhealthy services in one round give True, True, False, False.",
      "visibility": "public",
      "testId": "coordinator_full_report",
      "points": 20
    },
    {
      "id": "concurrent",
      "name": "Checks run at the same time",
      "description": "Every service's check has started before any is allowed to finish.",
      "visibility": "public",
      "testId": "coordinator_checks_concurrently",
      "points": 20
    },
    {
      "id": "bug",
      "name": "A bug cancels the round mid-backoff",
      "description": "A KeyError reaches the caller in an ExceptionGroup, and a sibling waiting out its backoff is cancelled and not retried.",
      "visibility": "public",
      "testId": "coordinator_bug_cancels_siblings_mid_backoff",
      "points": 20
    },
    {
      "id": "cancel",
      "name": "Cancellation gets through",
      "description": "Cancelling check_all cancels every check, and no cancelled check is called again.",
      "visibility": "hidden",
      "testId": "coordinator_cancellation_propagates",
      "points": 20
    }
  ],
  "optional": true,
  "tags": [
    "recovery",
    "retries",
    "taskgroup",
    "protocol",
    "cancellation"
  ]
});
