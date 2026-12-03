import { CodingChallengeSchema } from "../../schemas";

export const staleMarshalChallenge = CodingChallengeSchema.parse({
  id: "challenge-stale-marshal",
  title: "The Proving Grounds: Fenced State Store",
  description: "Implement a state store that rejects stale fencing tokens and preserves the latest accepted value.",
  difficulty: "intermediate",
  language: "python",
  pythonVersion: "3.12",
  starterCode: `from threading import Lock\n\nclass FencedStateStore:\n    def __init__(self):\n        self._lock = Lock()\n        self._records = {}\n\n    def write(self, key: str, value: str, token: int) -> bool:\n        """Accept a write if token >= the stored token.\n        Return False for stale writes; True for accepted writes.\n        A new key starts at token -1. Keep check and update atomic.\n        """\n        pass\n\n    def read(self, key: str) -> tuple[str, int] | None:\n        """Return (value, token), or None if missing."""\n        pass`,
  instructions: "Implement write() and read(). Each key stores a (value, token) pair. A new key has no stored token, and valid tokens are nonnegative integers. Accept a write if token >= the stored token; otherwise return False without modifying the record. Use the supplied Lock so checking and updating happen atomically. Equal-token writes are allowed in this exercise and represent the same lease epoch; production systems may need stricter ownership and sequencing rules. read() must return the latest accepted (value, token) tuple or None. Do not change the public method signatures.",
  expectedFunction: "FencedStateStore.write",
  timeLimitSeconds: 5,
  memoryLimitMb: 128,
  tests: [
    { id: "new", name: "Accept initial write", description: "Writing a new key with token 7 succeeds and read returns the value and token.", visibility: "public", testId: "fenced_store_initial_write", points: 10 },
    { id: "stale", name: "Reject stale token", description: "After token 8 commits, token 7 is rejected and the value remains unchanged.", visibility: "public", testId: "fenced_store_reject_stale", points: 20 },
    { id: "equal", name: "Allow equal token", description: "A second write with the same token is accepted under this exercise's policy.", visibility: "public", testId: "fenced_store_equal_token", points: 10 },
    { id: "independent", name: "Isolate keys", description: "Tokens are tracked separately for different record keys.", visibility: "public", testId: "fenced_store_independent_keys", points: 10 },
    { id: "race", name: "Concurrent write safety", description: "Racing token 7 and token 8 writers never leave token 7 as the final stored version.", visibility: "hidden", testId: "fenced_store_concurrent_writes", points: 30 },
    { id: "missing", name: "Missing record", description: "Reading an unknown key returns None.", visibility: "public", testId: "fenced_store_missing_key", points: 10 },
  ],
  tags: ["fencing-tokens", "threading", "atomicity", "state-machine"],
});
