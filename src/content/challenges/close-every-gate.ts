import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Close Every Gate: Dynamic Async Resource Management with AsyncExitStack (issue 324). */
export const closeEveryGateChallenge = CodingChallengeSchema.parse({
  "id": "challenge-close-every-gate",
  "title": "Close Every Gate: Owning a Runtime Set of Resources",
  "description": "Open a runtime-determined set of async resources, close them newest first on every exit path, keep the caller's exceptions intact and hand ownership over only when everything opened.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Close Every Gate: dynamic async resources with AsyncExitStack (issue 324).\n\nopener(name) returns an async context manager for one gate; entering it opens\nthe gate. Which gates, and how many, is only known at runtime.\n\"\"\"\n\nfrom collections.abc import Awaitable, Callable, Sequence\nfrom contextlib import AbstractAsyncContextManager, AsyncExitStack\nfrom typing import Any\n\nOpener = Callable[[str], AbstractAsyncContextManager[Any]]\n\n\ndef _check(names: Sequence[str]) -> list[str]:\n    names = list(names)\n    if any(not isinstance(name, str) or not name for name in names):\n        raise ValueError(\"gate names must be non-empty strings\")\n    if len(set(names)) != len(names):\n        raise ValueError(\"gate names must be unique\")\n    return names\n\n\nasync def open_gates(names: Sequence[str], opener: Opener) -> tuple[dict[str, Any], AsyncExitStack]:\n    \"\"\"Open every gate, in order, and hand the caller a stack that now owns them.\n\n    If one fails to open, the gates already open are closed (newest first) and the\n    error propagates; the caller never receives a half-open set.\n    \"\"\"\n    # TODO: validate with _check, then enter each gate on an AsyncExitStack and transfer\n    # ownership to the caller with pop_all() only once every gate is open.\n    raise NotImplementedError\n\n\nasync def patrol(names: Sequence[str], opener: Opener,\n                 work: Callable[[dict[str, Any]], Awaitable[Any]],\n                 audit: Callable[[], Awaitable[None]]) -> Any:\n    \"\"\"Open the gates, run work(gates), close everything, then await audit() last.\n\n    Every exit path closes every gate that opened, newest first: success, a gate that\n    fails to open, work that raises, cancellation, and a gate whose close raises.\n    \"\"\"\n    # TODO: validate with _check; register audit so it runs after every gate has closed;\n    # open the gates on the same stack; return the result of work(gates).\n    raise NotImplementedError\n",
  "instructions": "Implement open_gates(names, opener) and patrol(names, opener, work, audit). opener(name) returns an async context manager for one gate; entering it opens the gate. Both functions first validate names with the supplied _check (non-empty, unique strings) before opening anything. open_gates opens every gate in order and returns (gates, stack), where gates maps each name to what entering it returned and stack is an AsyncExitStack the caller now owns; if a gate fails to open, the gates already open are closed newest first and the error propagates. patrol opens the gates in order, awaits work(gates) and returns its result, and on every way out (success, a gate that fails to open, work that raises, cancellation, a gate whose close raises) closes every gate that opened, newest first, then awaits audit() last. A gate that failed to open is never closed. The work's own exception reaches the caller unchanged; if a close also fails, its error propagates with the work's exception as its context.",
  "expectedFunction": "patrol",
  "hints": [
    "Register audit with push_async_callback before entering any gate: exits run newest first.",
    "enter_async_context only pushes a gate's exit after its __aenter__ succeeds.",
    "Return stack.pop_all() as the last step inside async with AsyncExitStack() to transfer ownership."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "order",
      "name": "Newest first",
      "description": "Gates close in reverse and the audit runs last.",
      "visibility": "public",
      "testId": "cg_reverse_order",
      "points": 15
    },
    {
      "id": "acquisition",
      "name": "A gate that won't open",
      "description": "Only the gates that opened are closed; the work never runs.",
      "visibility": "public",
      "testId": "cg_failed_acquisition",
      "points": 15
    },
    {
      "id": "work",
      "name": "Work that fails",
      "description": "Everything closes and the same exception reaches the caller.",
      "visibility": "public",
      "testId": "cg_work_failure",
      "points": 10
    },
    {
      "id": "dynamic",
      "name": "Any number of gates",
      "description": "Zero or twelve gates, with AsyncMock work and audit.",
      "visibility": "public",
      "testId": "cg_dynamic_and_mocks",
      "points": 10
    },
    {
      "id": "cancellation",
      "name": "Cancellation",
      "description": "A cancelled patrol still closes every gate.",
      "visibility": "hidden",
      "testId": "cg_cancellation",
      "points": 15
    },
    {
      "id": "cleanup",
      "name": "A close that fails",
      "description": "The other gates still close; the error chains to the work's.",
      "visibility": "hidden",
      "testId": "cg_cleanup_failure",
      "points": 15
    },
    {
      "id": "ownership",
      "name": "Ownership transfer",
      "description": "open_gates hands over open gates only when all opened.",
      "visibility": "hidden",
      "testId": "cg_ownership_transfer",
      "points": 10
    },
    {
      "id": "validation",
      "name": "Names first",
      "description": "Bad names are refused before anything opens.",
      "visibility": "hidden",
      "testId": "cg_validation",
      "points": 10
    }
  ],
  "tags": [
    "asyncio",
    "context-managers",
    "resource-ownership",
    "cancellation",
    "python"
  ]
});
