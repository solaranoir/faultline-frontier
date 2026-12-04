import { CodingChallengeSchema } from "../../schemas";

export const overloadedOutpostChallenge = CodingChallengeSchema.parse({
  id: "challenge-overloaded-outpost",
  title: "The Proving Grounds: The Overloaded Outpost",
  description: "Build an async job processor that bounds its queue and its workers, times out stuck jobs, rejects what it cannot take, and shuts down cleanly.",
  difficulty: "advanced",
  language: "python",
  pythonVersion: "3.12",
  starterCode: "import asyncio\nimport time\n\n\nclass Outpost:\n    def __init__(\n        self, process, max_queue_size=5, worker_count=2, job_timeout=1.0, clock=time.monotonic\n    ):\n        self.process = process  # async def process(job_id) -> None\n        self.max_queue_size = max_queue_size\n        self.worker_count = worker_count\n        self.job_timeout = job_timeout  # seconds each job may run\n        self.clock = clock  # call it for the current time in seconds\n\n    async def start(self) -> None:\n        \"\"\"Create the bounded queue and start exactly worker_count workers.\"\"\"\n        pass\n\n    def submit(self, job_id: str) -> bool:\n        \"\"\"Queue job_id without waiting. Return False (and count it as rejected)\n        if the queue is full or shutdown has begun; otherwise True (accepted).\"\"\"\n        pass\n\n    async def shutdown(self) -> None:\n        \"\"\"Stop accepting, wait until every accepted job has finished, then stop\n        the workers. A failed or timed-out job must not block shutdown.\"\"\"\n        pass\n\n    def stats(self) -> dict:\n        \"\"\"Return counts: accepted, rejected, completed (succeeded), failed\n        (process raised), timed_out (ran past job_timeout), active (running\n        now), and queued (waiting in the queue).\"\"\"\n        pass\n\n    def oldest_queued_age(self) -> float:\n        \"\"\"Seconds the oldest still-queued job has waited, by self.clock.\n        0.0 when nothing is queued.\"\"\"\n        pass\n",
  instructions: "Implement Outpost. start() creates a bounded asyncio.Queue of max_queue_size and exactly worker_count worker tasks. submit(job_id) never waits: it returns True and counts the job as accepted if it fits in the queue, or returns False and counts it as rejected if the queue is full or shutdown has begun. Each worker runs await self.process(job_id) with a limit of job_timeout seconds and records the outcome as completed, failed (process raised), or timed_out; a failing or stuck job must never stop a worker or block shutdown. shutdown() stops accepting new jobs, waits until every accepted job has finished, then stops the workers so no tasks are left running. stats() returns the counts plus active (running now) and queued (waiting). oldest_queued_age() is how long the oldest still-queued job has waited, measured with self.clock, or 0.0. Do not change the public method signatures.",
  expectedFunction: "Outpost.submit",
  timeLimitSeconds: 10,
  memoryLimitMb: 128,
  tests: [
    { id: "accepts", name: "Five jobs", description: "Five submitted jobs are accepted and completed, and shutdown leaves nothing active or queued.", visibility: "public", testId: "overloaded_outpost_accepts_and_processes", points: 10 },
    { id: "full", name: "Reject when full", description: "With both workers blocked, 5 more jobs fit in the queue and 3 are rejected; the counts say so.", visibility: "public", testId: "overloaded_outpost_rejects_when_full", points: 20 },
    { id: "limit", name: "Two at a time", description: "Twenty jobs, submitted as fast as the queue allows, never run more than two at once.", visibility: "public", testId: "overloaded_outpost_concurrency_limit", points: 15 },
    { id: "timeouts", name: "Timeouts and failures", description: "A job past job_timeout is counted as timed out and a raising job as failed; the workers keep going.", visibility: "public", testId: "overloaded_outpost_timeouts_and_failures", points: 20 },
    { id: "shutdown", name: "Graceful shutdown", description: "Shutdown refuses new work, waits for accepted jobs, and leaves no tasks running.", visibility: "public", testId: "overloaded_outpost_graceful_shutdown", points: 15 },
    { id: "age", name: "Queue age", description: "The oldest-queued-age metric follows the injected clock as jobs are queued and started.", visibility: "hidden", testId: "overloaded_outpost_queue_age", points: 20 },
  ],
  tags: ["backpressure", "admission-control", "asyncio", "worker-pools", "timeouts"],
});
