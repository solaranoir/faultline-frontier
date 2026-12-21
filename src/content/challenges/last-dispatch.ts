import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Last Dispatch (issue 325): the resilient async client. Optional, like the warm-up it replaces, so the lesson's completion rule is unchanged. */
export const lastDispatchChallenge = CodingChallengeSchema.parse({
  "id": "challenge-last-dispatch",
  "title": "Last Dispatch: A Resilient Async Client",
  "description": "Fetch from several services under one shared deadline and concurrency limit, with per-dependency timeouts, request-scoped context and partial results.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import asyncio\nfrom collections.abc import Awaitable, Callable\nfrom contextvars import ContextVar\nfrom dataclasses import dataclass, field\nfrom typing import Any\n\nrequest_id: ContextVar[str] = ContextVar(\"request_id\", default=\"-\")\n\n\n@dataclass\nclass Report:\n    results: dict[str, Any] = field(default_factory=dict)\n    timed_out: list[str] = field(default_factory=list)\n    failed: list[str] = field(default_factory=list)\n\n\nasync def fetch_all(\n    services: dict[str, Callable[[], Awaitable[Any]]],\n    *,\n    request: str,\n    deadline: float,\n    limit: int = 2,\n    timeouts: dict[str, float] | None = None,\n    default_timeout: float = 1.0,\n) -> Report:\n    \"\"\"Call every service concurrently and report what came back.\n\n    - deadline: seconds for the whole fetch, shared by every call, counted\n      from when fetch_all starts. Waiting for a permit uses it up too.\n    - limit: one shared limit; at most `limit` services run at once.\n    - Each call runs for at most min(its timeout, the time left). Its\n      timeout is timeouts[name], or default_timeout if it has none. A\n      service whose turn comes after the deadline is not called at all.\n    - Outcomes: a result goes in results[name]; TimeoutError puts name in\n      timed_out; ConnectionError puts it in failed. Lists follow the order\n      of `services`.\n    - Any other exception is a bug: cancel the other calls and let it\n      propagate (an asyncio.TaskGroup raises it in an ExceptionGroup).\n      The caller's cancellation propagates too.\n    - Every service runs with request_id set to `request`; after fetch_all\n      returns or raises, the caller's own request_id is unchanged.\n    - Raise ValueError if limit < 1 or deadline is not greater than 0.\n    \"\"\"\n    pass\n",
  "instructions": "Implement fetch_all(services, *, request, deadline, limit=2, timeouts=None, default_timeout=1.0), which calls every service concurrently and returns a Report. deadline is the number of seconds for the whole fetch, shared by every call and counted from when fetch_all starts; waiting for a permit uses it up too. One shared limit lets at most limit services run at once. Each call runs for at most min(its timeout, the time left), where its timeout is timeouts[name] or default_timeout. A service whose turn comes after the deadline is not called. A result goes in results[name]; TimeoutError puts the name in timed_out and ConnectionError in failed; the lists follow the order of services. Any other exception is a bug: cancel the other calls and let it propagate (an asyncio.TaskGroup raises it in an ExceptionGroup); the caller's cancellation propagates too. Every service runs with request_id set to request, and the caller's own request_id is unchanged afterwards. Raise ValueError if limit is below 1 or deadline is not greater than 0. Do not change the signature.",
  "expectedFunction": "fetch_all",
  "hints": [
    "Compute the cutoff once with asyncio.get_running_loop().time() + deadline, before creating any task.",
    "Inside the semaphore, compute what is left; if nothing is, record timed_out without calling the service.",
    "Set request_id before creating the tasks (each task copies the current context) and reset it in a finally."
  ],
  "timeLimitSeconds": 15,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "all",
      "name": "Every service answers",
      "description": "Three fast services: every result is returned, each call sees the request id, and the caller's own id is restored.",
      "visibility": "public",
      "testId": "dispatch_all_succeed",
      "points": 15
    },
    {
      "id": "limit",
      "name": "One shared limit",
      "description": "With a limit of 2, exactly two of five services run until one finishes.",
      "visibility": "public",
      "testId": "dispatch_respects_limit",
      "points": 15
    },
    {
      "id": "timeouts",
      "name": "Per-dependency timeouts",
      "description": "A hanging service with a 50 ms timeout is timed out and cancelled; the others' results are still returned.",
      "visibility": "public",
      "testId": "dispatch_per_dependency_timeouts",
      "points": 15
    },
    {
      "id": "deadline",
      "name": "The deadline covers queueing",
      "description": "With a limit of 1 and a 100 ms deadline, services still queued when it passes are timed out without being called.",
      "visibility": "public",
      "testId": "dispatch_shared_deadline_covers_queueing",
      "points": 20
    },
    {
      "id": "failed",
      "name": "Connection failures",
      "description": "A ConnectionError is reported as failed, not raised.",
      "visibility": "public",
      "testId": "dispatch_connection_errors_are_failures",
      "points": 10
    },
    {
      "id": "bug",
      "name": "Bugs cancel the rest",
      "description": "A ValueError reaches the caller and the other calls are cancelled before fetch_all returns.",
      "visibility": "hidden",
      "testId": "dispatch_bug_cancels_siblings",
      "points": 15
    },
    {
      "id": "cancel",
      "name": "Caller cancellation",
      "description": "Cancelling the caller cancels every call and restores the caller's request id.",
      "visibility": "hidden",
      "testId": "dispatch_caller_cancellation",
      "points": 10
    }
  ],
  "optional": true,
  "tags": [
    "deadlines",
    "concurrency",
    "timeouts",
    "contextvars",
    "asyncio",
    "pytest"
  ]
});
