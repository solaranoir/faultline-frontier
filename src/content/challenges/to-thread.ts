import { CodingChallengeSchema } from "../../schemas";

/** Practical work for C-FG-02 runtime behaviour (#188). */
export const toThreadChallenge = CodingChallengeSchema.parse({
  id: "challenge-to-thread",
  title: "Don't Block the Trail: The Legacy Ledger",
  description: "Call a blocking legacy lookup from async code without stalling the event loop, run at most N at once, and keep that bound when callers cancel.",
  difficulty: "intermediate",
  language: "python",
  pythonVersion: "3.12",
  starterCode: "import asyncio\nfrom collections.abc import Callable\n\n\nclass TrailGateway:\n    \"\"\"Calls a blocking lookup from async code without stalling the event loop.\n\n    lookup(key) is ordinary synchronous code (a legacy driver): it blocks\n    while it works. At most max_threads lookups may run at the same time.\n    \"\"\"\n\n    def __init__(self, lookup: Callable[[str], str], max_threads: int) -> None:\n        self._lookup = lookup\n        self._max_threads = max_threads\n\n    async def fetch(self, key: str) -> str:\n        \"\"\"Return lookup(key), keeping the event loop free while it runs.\n\n        Errors from lookup reach the caller. A cancelled caller stops waiting,\n        but its lookup keeps running in its thread until it returns, and it\n        still counts against max_threads until then.\n        \"\"\"\n        pass\n",
  instructions: "Implement TrailGateway.fetch(key). lookup is ordinary synchronous code: it blocks while it works, like a legacy database driver. fetch must return lookup(key) without holding up the event loop, so other coroutines keep running while it waits; asyncio.to_thread runs a function in a worker thread and awaits it. Errors from lookup reach the caller unchanged. At most max_threads lookups may run at once; when more callers arrive, they wait their turn. A caller can be cancelled while its lookup runs: it stops waiting, but the thread can't be stopped, so its lookup keeps running and keeps counting against max_threads until it returns. Do not change the class name or method signatures.",
  expectedFunction: "TrailGateway.fetch",
  hints: [
    "A synchronous call inside async def still blocks the loop. Hand it to asyncio.to_thread and await that instead.",
    "An asyncio.Semaphore(max_threads) bounds how many lookups run. But if you release it when the caller is cancelled, the thread is still running and a new lookup takes its place.",
    "Start the thread as its own future, release the slot in that future's done callback, and await asyncio.shield(future): cancelling the caller then leaves the slot held until the thread really finishes.",
  ],
  timeLimitSeconds: 10,
  memoryLimitMb: 128,
  tests: [
    { id: "result", name: "Returns the lookup's record", description: "fetch returns exactly what lookup returned.", visibility: "public", testId: "to_thread_returns_result", points: 15 },
    { id: "responsive", name: "The loop keeps running", description: "While a 0.3 second blocking lookup runs, a heartbeat on the same event loop keeps ticking.", visibility: "public", testId: "to_thread_loop_stays_responsive", points: 25 },
    { id: "errors", name: "Errors reach the caller", description: "A KeyError raised by lookup reaches the caller unchanged.", visibility: "public", testId: "to_thread_errors_propagate", points: 15 },
    { id: "bound", name: "Parallel, within the limit", description: "Nine slow lookups with a limit of three run three at a time, never more.", visibility: "public", testId: "to_thread_runs_in_parallel_within_limit", points: 20 },
    { id: "cancel", name: "Cancelling keeps the bound", description: "Cancelled callers' lookups still hold their slots until their threads finish, so new lookups wait.", visibility: "hidden", testId: "to_thread_cancel_keeps_the_bound", points: 25 },
  ],
  tags: ["to_thread", "asyncio", "threads", "cancellation"],
});
