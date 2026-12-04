import { CodingChallengeSchema } from "../../schemas";

export const adaptiveClientChallenge = CodingChallengeSchema.parse({
  id: "challenge-adaptive-client",
  title: "The Proving Grounds: The Adaptive Client",
  description: "Build a dependency client that sheds requests over its current limit, halves the limit on timeouts, grows it on success, and never leaks capacity.",
  difficulty: "intermediate",
  language: "python",
  pythonVersion: "3.12",
  starterCode: "import asyncio\n\n\nclass Overloaded(Exception):\n    \"\"\"Raised when a request arrives while the client is at its current limit.\"\"\"\n\n\nclass AdaptiveClient:\n    def __init__(self, call, initial_limit=10, minimum_limit=2, maximum_limit=50, timeout=1.0):\n        self.call = call  # async def call(*args) -> result: the unreliable dependency\n        self.limit = initial_limit\n        self.minimum_limit = minimum_limit\n        self.maximum_limit = maximum_limit\n        self.timeout = timeout  # seconds; a timeout means the dependency is overloaded\n        self.in_flight = 0\n\n    async def request(self, *args):\n        \"\"\"Call the dependency, adapting the limit to how it responds.\n\n        - If in_flight >= limit, raise Overloaded at once (nothing is called).\n        - Otherwise run `await self.call(*args)` with a limit of self.timeout seconds.\n        - Success: return the result; the limit grows by 1, up to maximum_limit.\n        - Timeout (the call ran past self.timeout, or raised TimeoutError itself):\n          the limit halves (limit // 2), down to minimum_limit; raise TimeoutError.\n        - Any other exception, or cancellation: the limit is unchanged; let it propagate.\n        - In every case the request stops counting as in flight when it ends.\n        - Lowering the limit never cancels requests that are already running.\n        \"\"\"\n        pass\n",
  instructions: "Implement AdaptiveClient.request(*args). If in_flight has reached the current limit, raise Overloaded immediately without calling the dependency. Otherwise count the request as in flight and run await self.call(*args) with a limit of self.timeout seconds. On success, return the result and add 1 to the limit, up to maximum_limit. On a timeout (the call ran past self.timeout, or raised TimeoutError itself), halve the limit with integer division, down to minimum_limit, and raise TimeoutError. Any other exception, and cancellation, leave the limit unchanged and propagate. In every case the request stops counting as in flight when it ends. Lowering the limit must never cancel requests that are already running; it only affects new admissions. Do not change the public method signatures.",
  expectedFunction: "AdaptiveClient.request",
  timeLimitSeconds: 10,
  memoryLimitMb: 128,
  tests: [
    { id: "grow", name: "Healthy growth", description: "Five successes raise the limit from 10 to 15.", visibility: "public", testId: "adaptive_client_healthy_increases", points: 10 },
    { id: "halve", name: "Timeouts halve the limit", description: "A timeout halves the limit and releases the slot; a different error changes nothing.", visibility: "public", testId: "adaptive_client_timeout_decreases", points: 20 },
    { id: "bounds", name: "Floor and ceiling", description: "Repeated timeouts stop at the minimum limit; repeated successes stop at the maximum.", visibility: "public", testId: "adaptive_client_floor_and_ceiling", points: 15 },
    { id: "cancel", name: "Cancellation releases capacity", description: "A cancelled request frees its slot and does not change the limit.", visibility: "public", testId: "adaptive_client_cancel_releases", points: 15 },
    { id: "admission", name: "Admission respects the limit", description: "Five concurrent requests against a limit of 3: three reach the dependency, two get Overloaded.", visibility: "public", testId: "adaptive_client_respects_limit", points: 20 },
    { id: "lowered", name: "Lowering the limit mid-flight", description: "After the limit drops below the number running, those requests still finish and admission resumes at the right moment.", visibility: "hidden", testId: "adaptive_client_lowered_limit", points: 20 },
  ],
  tags: ["adaptive-concurrency", "aimd", "asyncio", "timeouts", "load-shedding"],
});
