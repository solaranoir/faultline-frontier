import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Preserve the Contract: ParamSpec and Typed Decorators (issue 337): retry and audit decorators that keep the wrapped function's signature and metadata. */
export const preserveTheContractChallenge = CodingChallengeSchema.parse({
  "id": "challenge-preserve-the-contract",
  "title": "Preserve the Contract: Decorators That Keep Their Promises",
  "description": "Write a retry decorator and an audit decorator, typed with ParamSpec, that pass arguments through unchanged and keep the wrapped function's metadata.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "from collections.abc import Callable\nfrom functools import wraps  # noqa: F401 (you will need it)\nfrom typing import Any, ParamSpec, TypeVar\n\nP = ParamSpec(\"P\")\nR = TypeVar(\"R\")\n\n\ndef retry(\n    times: int, on: tuple[type[BaseException], ...]\n) -> Callable[[Callable[P, R]], Callable[P, R]]:\n    \"\"\"A decorator factory. The decorated function is called up to `times`\n    attempts in total. An exception that is an instance of one of `on` causes\n    another attempt; after the last attempt it is raised. Any other exception\n    is raised at once, without another attempt. The arguments reach the\n    function unchanged, and its result is returned unchanged.\n\n    Raise ValueError at once (when retry(...) is called) if times is not an\n    int of at least 1 (bool is not accepted) or `on` is empty. The wrapper\n    keeps the function's __name__, __doc__, __wrapped__ and inspect.signature.\n    \"\"\"\n    pass\n\n\ndef audited(\n    log: list[tuple[str, tuple[Any, ...], dict[str, Any]]],\n) -> Callable[[Callable[P, R]], Callable[P, R]]:\n    \"\"\"A decorator factory. Before each call, append (function name, args,\n    kwargs) to log, with args as a tuple and kwargs as a dict. Then call the\n    function and return its result; exceptions propagate. Keep metadata as retry\n    does.\"\"\"\n    pass\n",
  "instructions": "Implement retry(times, on), a decorator factory: the decorated function is attempted up to times in all; an exception that is an instance of one of on causes another attempt and is raised after the last; any other exception is raised at once. retry raises ValueError immediately if times is not an int of at least 1 (bool included) or on is empty. Implement audited(log): before each call append (function name, args as a tuple, kwargs as a dict) to log, then call the function. Both pass arguments through unchanged, return the result unchanged, and keep __name__, __doc__, __wrapped__ and inspect.signature, so a call the original would reject still raises TypeError.",
  "expectedFunction": "retry",
  "hints": [
    "Type the wrapper as (*args: P.args, **kwargs: P.kwargs) -> R and the decorator as Callable[P, R] -> Callable[P, R].",
    "functools.wraps copies the name, docstring and __wrapped__; inspect.signature follows __wrapped__.",
    "except on: works with a tuple of exception types. Re-raise on the last attempt with a bare raise.",
    "Validate times and on in the factory, before any function is decorated."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "metadata",
      "name": "Metadata kept",
      "description": "Name, docstring, __wrapped__ and signature survive both decorators, even stacked.",
      "visibility": "public",
      "testId": "ptc_metadata",
      "points": 15
    },
    {
      "id": "pass-through",
      "name": "Arguments and result",
      "description": "Positional and keyword arguments arrive unchanged and the result comes back unchanged.",
      "visibility": "public",
      "testId": "ptc_arguments_and_result",
      "points": 10
    },
    {
      "id": "bad-calls",
      "name": "Bad calls still fail",
      "description": "A call the original rejects still raises TypeError through the wrapper.",
      "visibility": "public",
      "testId": "ptc_bad_calls_still_fail",
      "points": 10
    },
    {
      "id": "retries",
      "name": "Retries",
      "description": "Listed exceptions are retried with the same arguments until a result.",
      "visibility": "public",
      "testId": "ptc_retries",
      "points": 15
    },
    {
      "id": "gives-up",
      "name": "Gives up",
      "description": "After times attempts the last exception is raised; times=1 means no retry.",
      "visibility": "hidden",
      "testId": "ptc_gives_up",
      "points": 15
    },
    {
      "id": "other-errors",
      "name": "Other errors",
      "description": "Unlisted exceptions are raised at once; subclasses of listed ones are retried.",
      "visibility": "hidden",
      "testId": "ptc_other_errors_not_retried",
      "points": 15
    },
    {
      "id": "validation",
      "name": "Validation",
      "description": "Invalid times or an empty exception list raise ValueError at once.",
      "visibility": "hidden",
      "testId": "ptc_validation",
      "points": 10
    },
    {
      "id": "audit",
      "name": "Audit log",
      "description": "The log records a tuple and a dict before the call, even when the call fails.",
      "visibility": "hidden",
      "testId": "ptc_audit_copies",
      "points": 10
    }
  ],
  "tags": [
    "typing",
    "paramspec",
    "decorators",
    "retries"
  ]
});
