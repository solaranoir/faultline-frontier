import { CodingChallengeSchema } from "../../schemas";

/** Greenhorn warm-up (#136): about ten minutes, no prior lesson required. */
export const warmupBackoffChallenge = CodingChallengeSchema.parse({
  id: "challenge-warmup-backoff",
  title: "Greenhorn Warm-up: Retry With Backoff",
  description: "Retry transient failures with capped exponential backoff and full jitter, and give up cleanly.",
  difficulty: "beginner",
  language: "python",
  pythonVersion: "3.12",
  starterCode: "from collections.abc import Callable\nfrom typing import Any\n\nRETRYABLE = (ConnectionError, TimeoutError)\n\n\ndef backoff_delay(attempt: int, base: float, cap: float, rand: Callable[[], float]) -> float:\n    \"\"\"Delay before retry number `attempt` (0 for the first retry).\n\n    Capped exponential backoff with full jitter:\n    rand() * min(cap, base * 2**attempt), where rand() is in [0, 1).\n    \"\"\"\n    pass\n\n\ndef call_with_retry(\n    operation: Callable[[], Any],\n    *,\n    max_attempts: int,\n    base: float,\n    cap: float,\n    sleep: Callable[[float], None],\n    rand: Callable[[], float],\n) -> Any:\n    \"\"\"Call operation() up to max_attempts times in total.\n\n    Retry only RETRYABLE errors, calling sleep(backoff_delay(...)) before\n    each retry. Re-raise the last error when attempts run out. Any other\n    exception goes straight to the caller, with no retry and no sleep.\n    \"\"\"\n    pass\n",
  instructions: "Implement backoff_delay(attempt, base, cap, rand), which returns rand() * min(cap, base * 2**attempt), where attempt is 0 for the first retry. Attempt numbers can get very large during a long outage, so the delay must stay at the cap instead of overflowing. Then implement call_with_retry(operation, max_attempts, base, cap, sleep, rand): call operation() up to max_attempts times in total. Retry only ConnectionError and TimeoutError (the RETRYABLE tuple), calling sleep(backoff_delay(retry_number, ...)) before each retry. When attempts run out, re-raise the last error, and don't sleep after the final attempt. Any other exception is a bug, not an outage: let it through at once with no retry and no sleep. sleep and rand are passed in so tests can control time and randomness. Do not change the function signatures.",
  expectedFunction: "call_with_retry",
  timeLimitSeconds: 5,
  memoryLimitMb: 128,
  tests: [
    { id: "grows", name: "Grows and caps", description: "With rand() = 1 the delays double from base and stop at cap.", visibility: "public", testId: "warmup_backoff_delay_grows_and_caps", points: 15},
    { id: "jitter", name: "Full jitter", description: "The delay scales with rand(), from 0 up to the capped ceiling.", visibility: "public", testId: "warmup_backoff_full_jitter", points: 15},
    { id: "recover", name: "Recovers from transient errors", description: "Two transient failures then success: three calls, two sleeps with growing delays.", visibility: "public", testId: "warmup_backoff_recovers_from_transient_errors", points: 20},
    { id: "give-up", name: "Gives up cleanly", description: "After max_attempts failures the last error is raised, with no sleep after the final attempt.", visibility: "public", testId: "warmup_backoff_gives_up", points: 15},
    { id: "bugs", name: "No retry for bugs", description: "A ValueError is raised at once, with one call and no sleep.", visibility: "public", testId: "warmup_backoff_no_retry_for_bugs", points: 15},
    { id: "bounds", name: "Randomized bounds", description: "500 random settings, including huge attempt numbers, stay within the capped ceiling.", visibility: "hidden", testId: "warmup_backoff_randomized_bounds", points: 20},
  ],
  optional: true,
  tags: ["retries", "backoff", "jitter", "warm-up"],
});
