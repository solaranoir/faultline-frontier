import { CodingChallengeSchema } from "../../schemas";

/** Greenhorn warm-up (#136): about ten minutes, no prior lesson required. */
export const warmupTimeoutChallenge = CodingChallengeSchema.parse({
  id: "challenge-warmup-timeout",
  title: "Greenhorn Warm-up: Out of Time",
  description: "Wrap a slow async call in a timeout that returns a fallback, cancels the stuck work, and never hides real errors.",
  difficulty: "beginner",
  language: "python",
  pythonVersion: "3.12",
  starterCode: "import asyncio\nfrom collections.abc import Awaitable, Callable\nfrom typing import Any\n\n\nasync def call_with_timeout(\n    operation: Callable[[], Awaitable[Any]],\n    seconds: float,\n    fallback: Any = None,\n) -> Any:\n    \"\"\"Await operation() for at most `seconds`.\n\n    Return its result if it finishes in time. If it times out, cancel it\n    and return `fallback`. Let every other exception reach the caller,\n    and never swallow the caller's own cancellation.\n    \"\"\"\n    pass\n",
  instructions: "Implement call_with_timeout(operation, seconds, fallback). operation is a zero-argument async function: call it, and await the result for at most seconds. If it finishes in time, return its result. If it doesn't, the slow operation must be cancelled (not left running in the background) and you return fallback. Any other exception the operation raises reaches the caller unchanged. If the caller cancels call_with_timeout itself, let that cancellation propagate: a cancelled caller is not a timeout. Tip: asyncio.wait_for already cancels the operation on timeout and raises TimeoutError. Do not change the function signature.",
  expectedFunction: "call_with_timeout",
  timeLimitSeconds: 5,
  memoryLimitMb: 128,
  tests: [
    { id: "fast", name: "Fast reply", description: "An operation that finishes in time returns its own result.", visibility: "public", testId: "warmup_timeout_fast_result", points: 15},
    { id: "slow", name: "Slow reply gets the fallback", description: "An operation stuck for 30 seconds returns the fallback after a 0.05 second timeout, without waiting it out.", visibility: "public", testId: "warmup_timeout_slow_returns_fallback", points: 25},
    { id: "cancel", name: "Stuck work is cancelled", description: "The slow operation is cancelled before the fallback is returned.", visibility: "public", testId: "warmup_timeout_cancels_slow_operation", points: 20},
    { id: "errors", name: "Real errors propagate", description: "A ValueError from the operation reaches the caller instead of becoming the fallback.", visibility: "public", testId: "warmup_timeout_errors_propagate", points: 20},
    { id: "caller", name: "Caller cancellation", description: "Cancelling the caller raises CancelledError rather than returning the fallback.", visibility: "hidden", testId: "warmup_timeout_caller_cancellation", points: 20},
  ],
  optional: true,
  tags: ["timeouts", "asyncio", "cancellation", "warm-up"],
});
