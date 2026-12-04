import { CodingChallengeSchema } from "../../schemas";

export const expiringClaimChallenge = CodingChallengeSchema.parse({
  id: "challenge-expiring-claim",
  title: "The Proving Grounds: The Expiring Claim",
  description: "Implement a lease manager with an injected clock and fencing tokens that holds up at the exact expiry boundary and under concurrent acquisition.",
  difficulty: "advanced",
  language: "python",
  pythonVersion: "3.12",
  starterCode: "import threading\n\n\nclass LeaseManager:\n    def __init__(self, clock):\n        self.clock = clock  # call it to get the current time in seconds (a float)\n        self._lock = threading.Lock()\n        self._leases = {}\n\n    def acquire(self, resource: str, worker: str, ttl: float) -> int | None:\n        \"\"\"Grant worker a lease on resource for ttl seconds, if no lease is active.\n\n        A lease is active while clock() < expires_at: it has expired at exactly\n        expires_at. Return the new fencing token, or None if someone else (or\n        worker itself) holds an active lease. Tokens start at 1 for each resource\n        and strictly increase; a token is never issued twice.\n        \"\"\"\n        pass\n\n    def renew(self, resource: str, worker: str, token: int, ttl: float) -> bool:\n        \"\"\"Extend the active lease to clock() + ttl.\n\n        Only the current holder with the current token may renew, and only\n        while the lease is still active. Return True if renewed.\n        \"\"\"\n        pass\n\n    def release(self, resource: str, worker: str, token: int) -> bool:\n        \"\"\"End the holder's active lease early so another worker can acquire.\n\n        Return True if the lease was released.\n        \"\"\"\n        pass\n\n    def write(self, resource: str, token: int, value: str) -> bool:\n        \"\"\"The protected storage: accept the write only if token is the most\n        recently issued token for resource. Return True if accepted.\n        \"\"\"\n        pass\n\n    def read(self, resource: str) -> str | None:\n        \"\"\"Return the last accepted value for resource, or None.\"\"\"\n        pass\n",
  instructions: "Implement LeaseManager. Every method takes the time from self.clock(), never from time or datetime, so the tests control it exactly. A lease is active while clock() < expires_at: at exactly expires_at it has expired and another worker may acquire it. acquire() grants a lease only when none is active and returns a fencing token; tokens start at 1 for each resource, strictly increase, and are never reissued, not even after a release. renew() and release() succeed only for the current holder with the current token while the lease is active. write() is the protected storage: it accepts only the most recently issued token for the resource, so a worker that paused past its lease cannot overwrite the new holder. Many threads may call these methods at once: reading the clock, checking the lease, and updating it must happen as one step. Do not change the public method signatures.",
  expectedFunction: "LeaseManager.acquire",
  timeLimitSeconds: 5,
  memoryLimitMb: 128,
  tests: [
    { id: "timeline", name: "The brief's timeline", description: "A acquires at 0 s (token 1), B is rejected at 9 s and gets token 2 at 10 s; at 11 s A's write is rejected and B's is accepted.", visibility: "public", testId: "expiring_claim_timeline", points: 20 },
    { id: "boundary", name: "The exact boundary", description: "1 ms before expires_at the lease still holds; at exactly expires_at it has expired. A holder cannot acquire its own resource twice.", visibility: "public", testId: "expiring_claim_boundary", points: 15 },
    { id: "renewal", name: "Renewal", description: "Only the holder with the current token renews, and only while the lease is still active.", visibility: "public", testId: "expiring_claim_renewal", points: 15 },
    { id: "release", name: "Release", description: "Only the holder releases, once; the next lease gets a larger token and the released token can no longer write.", visibility: "public", testId: "expiring_claim_release", points: 10 },
    { id: "concurrent", name: "Twenty workers at the expiry instant", description: "When A's lease expires, 20 threads acquire at once: exactly one gets token 2.", visibility: "public", testId: "expiring_claim_concurrent_acquire", points: 20 },
    { id: "tokens", name: "Tokens are never reused", description: "Tokens strictly increase across expiry, release, and reacquisition, and each resource keeps its own sequence.", visibility: "hidden", testId: "expiring_claim_tokens_never_reused", points: 20 },
  ],
  tags: ["leases", "fencing-tokens", "clocks", "concurrency", "threading"],
});
