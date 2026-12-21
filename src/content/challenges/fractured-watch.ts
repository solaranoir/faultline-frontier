import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Fractured Watch (issue 287): concurrent health checks in a TaskGroup. */
export const fracturedWatchChallenge = CodingChallengeSchema.parse({
  "id": "challenge-fractured-watch",
  "title": "The Fractured Watch: Every Lookout at Once",
  "description": "Run every health check concurrently in a TaskGroup: report expected failures as unhealthy, and let a real bug cancel the rest of the round.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import asyncio\nfrom collections.abc import Awaitable, Callable\n\nEXPECTED = (ConnectionError, TimeoutError)\n\n\nasync def check_all(checks: dict[str, Callable[[], Awaitable[bool]]]) -> dict[str, bool]:\n    \"\"\"Run every health check at the same time and report each result.\n\n    checks maps a dependency name to an async function returning True\n    (healthy) or False (unhealthy).\n\n    - All checks run concurrently, in an asyncio.TaskGroup.\n    - A check that raises one of EXPECTED is reported as False; the other\n      checks carry on.\n    - Any other exception is a bug: the remaining checks are cancelled and\n      the error reaches the caller in the ExceptionGroup TaskGroup raises.\n    - If check_all itself is cancelled, every running check is cancelled\n      and the cancellation propagates.\n    - Return a dict with every name in checks.\n    \"\"\"\n    pass\n",
  "instructions": "Implement the async function check_all(checks). checks maps a dependency name to an async function that returns True (healthy) or False (unhealthy). Run all the checks at the same time in an asyncio.TaskGroup and return a dict with a result for every name. A check that raises one of EXPECTED (ConnectionError, TimeoutError) is reported as False, and the other checks carry on. Any other exception is a bug: the remaining checks must be cancelled, and the error reaches the caller in the ExceptionGroup that TaskGroup raises. If check_all itself is cancelled, every running check is cancelled and the cancellation propagates. Do not retry anything here, and do not change the signature.",
  "expectedFunction": "check_all",
  "hints": [
    "Awaiting each check in a loop runs them one after another. Start each as a task with group.create_task().",
    "Wrap each check in a small coroutine that catches only EXPECTED and returns False. Anything else should escape to the group.",
    "After the async with block ends, every task has finished, so task.result() gives its value."
  ],
  "timeLimitSeconds": 5,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "results",
      "name": "Reports every result",
      "description": "A healthy and an unhealthy check: {\"api\": True, \"db\": False}.",
      "visibility": "public",
      "testId": "watch_all_healthy",
      "points": 15
    },
    {
      "id": "concurrent",
      "name": "Checks run at the same time",
      "description": "Every check has started before any is allowed to finish.",
      "visibility": "public",
      "testId": "watch_runs_concurrently",
      "points": 20
    },
    {
      "id": "expected",
      "name": "Expected failures are unhealthy",
      "description": "TimeoutError and ConnectionError are reported as False while the other check returns True.",
      "visibility": "public",
      "testId": "watch_expected_failure_is_unhealthy",
      "points": 20
    },
    {
      "id": "bug",
      "name": "A bug cancels the round",
      "description": "A KeyError reaches the caller in an ExceptionGroup, and the other running checks are cancelled.",
      "visibility": "public",
      "testId": "watch_unexpected_error_cancels_siblings",
      "points": 25
    },
    {
      "id": "cancel",
      "name": "Cancellation propagates",
      "description": "Cancelling check_all cancels every running check; an empty dict gives an empty report.",
      "visibility": "hidden",
      "testId": "watch_cancellation_propagates",
      "points": 20
    }
  ],
  "tags": [
    "asyncio",
    "taskgroup",
    "exception-groups",
    "cancellation"
  ]
});
