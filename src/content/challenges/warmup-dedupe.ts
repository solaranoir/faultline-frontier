import { CodingChallengeSchema } from "../../schemas";

/** Greenhorn warm-up (#136): about ten minutes, no prior lesson required. */
export const warmupDedupeChallenge = CodingChallengeSchema.parse({
  id: "challenge-warmup-dedupe",
  title: "Greenhorn Warm-up: The Phantom POST",
  description: "Use idempotency keys so a retried request returns the original outcome instead of writing twice.",
  difficulty: "beginner",
  language: "python",
  pythonVersion: "3.12",
  starterCode: "from collections.abc import Callable\nfrom threading import Lock\nfrom typing import Any\n\n\nclass KeyReuseError(Exception):\n    \"\"\"The idempotency key was already used for a different request.\"\"\"\n\n\nclass IdempotentHandler:\n    def __init__(self, apply: Callable[[dict], Any]):\n        self._apply = apply\n        self._lock = Lock()\n        self._results = {}\n\n    def handle(self, key: str, body: dict) -> Any:\n        \"\"\"Apply `body` at most once per idempotency key.\n\n        - New key: call self._apply(body), remember the result, return it.\n        - Same key, same body: return the remembered result; don't apply again.\n        - Same key, different body: raise KeyReuseError.\n        - If apply raises, remember nothing, so a retry can try again.\n        \"\"\"\n        pass\n",
  instructions: "Implement IdempotentHandler.handle(key, body). The first request with a key calls self._apply(body), remembers the body and the result, and returns the result. A retry with the same key and an equal body returns the remembered result without calling apply again. The same key with a different body raises KeyReuseError. If apply raises, remember nothing and let the exception propagate, so a later retry can try again. Many clients may retry the same key at once: use the supplied Lock so checking and recording happen atomically. Do not change the public method signatures.",
  expectedFunction: "IdempotentHandler.handle",
  timeLimitSeconds: 5,
  memoryLimitMb: 128,
  tests: [
    { id: "retry", name: "Retry returns the original", description: "A retry with the same key and body returns the first result and stores nothing new.", visibility: "public", testId: "warmup_dedupe_retry_returns_original", points: 25},
    { id: "keys", name: "Independent keys", description: "Different keys are separate requests, even with equal bodies.", visibility: "public", testId: "warmup_dedupe_independent_keys", points: 15},
    { id: "reuse", name: "Key reuse rejected", description: "Reusing a key for a different body raises KeyReuseError and changes nothing.", visibility: "public", testId: "warmup_dedupe_key_reuse_rejected", points: 20},
    { id: "failure", name: "Failures are not remembered", description: "If apply fails, a retry with the same key applies the request.", visibility: "public", testId: "warmup_dedupe_failure_not_remembered", points: 20},
    { id: "race", name: "Concurrent retries", description: "Eight clients retrying one key at the same moment store exactly one row and all get its result.", visibility: "hidden", testId: "warmup_dedupe_concurrent_retries", points: 20},
  ],
  optional: true,
  tags: ["idempotency", "retries", "threading", "warm-up"],
});
