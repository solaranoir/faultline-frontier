import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Bottleneck Trail: Backpressure and Bounded Queues (issue 322): admission and queue accounting. */
export const backpressureAndQueuesChallenge = CodingChallengeSchema.parse({
  id: "challenge-backpressure-and-queues",
  title: "The Bottleneck Trail: Admit, Drain, Account",
  description:
    "Reject work at a full queue instead of waiting, drain a queue with a fixed pool of workers, and account for every item exactly once.",
  difficulty: "intermediate",
  language: "python",
  pythonVersion: "3.12",
  starterCode:
    'import asyncio\nfrom collections.abc import Awaitable, Callable\nfrom typing import Any\n\n\ndef offer(queue: asyncio.Queue, item: Any) -> bool:\n    """Admit item without waiting, or reject it.\n\n    Return True if the item was put on the queue, False if the queue is full.\n    Never wait and never raise for a full queue.\n    """\n    pass\n\n\nasync def drain(\n    queue: asyncio.Queue,\n    process: Callable[[Any], Awaitable[Any]],\n    *,\n    workers: int,\n) -> tuple[list[Any], list[Any]]:\n    """Process everything on the queue with `workers` concurrent workers.\n\n    - Each worker repeatedly takes an item and awaits process(item).\n    - An item whose process() returns goes in `done`; one whose process()\n      raises an Exception goes in `failed`, and the worker carries on.\n    - Call task_done() exactly once for every item taken, success or not.\n    - Wait for the queue to be fully processed (join()), then stop the\n      workers and wait for them to finish: no task may be left running.\n    - If drain() itself is cancelled, cancel the workers too, wait for them,\n      and let the cancellation propagate.\n    - Return (done, failed). Raise ValueError if workers < 1.\n    """\n    pass\n',
  instructions:
    "Implement two functions. offer(queue, item) admits item with put_nowait() and returns True, or returns False if the queue is full: it never waits and never raises for a full queue. drain(queue, process, *, workers) starts exactly `workers` worker tasks (ValueError if workers < 1). Each worker repeatedly takes an item and awaits process(item): an item whose process() returns goes in done, one whose process() raises an Exception goes in failed, and the worker carries on with the next item. Call task_done() exactly once for every item taken, success or failure. When join() returns, cancel the workers and wait for them, so no task is left running, then return (done, failed). If drain() itself is cancelled, cancel the workers too, wait for them, and let the cancellation propagate. Do not change the signatures.",
  expectedFunction: "drain",
  hints: [
    "asyncio.QueueFull is what put_nowait() raises on a full queue.",
    "Put task_done() in a finally block so a failed item is still counted as handled.",
    "Catch Exception, not BaseException: a worker must still stop when it is cancelled.",
    "Wrap join() in try/finally so the workers are cancelled and awaited on every exit path.",
  ],
  timeLimitSeconds: 10,
  memoryLimitMb: 128,
  tests: [
    {
      id: "offer",
      name: "A full queue rejects",
      description:
        "offer() admits two items into a queue of 2 and rejects the next two without waiting; rejected items never reach the queue.",
      visibility: "public",
      testId: "queue_offer_rejects_when_full",
      points: 15,
    },
    {
      id: "drain",
      name: "Everything is processed",
      description:
        "Six items, two workers: all six end up in done, the queue is empty and no worker task is left running.",
      visibility: "public",
      testId: "queue_drain_processes_everything",
      points: 15,
    },
    {
      id: "failures",
      name: "Failures are recorded",
      description:
        "Items whose processing raises go in failed, the rest in done, and no item appears in both.",
      visibility: "public",
      testId: "queue_drain_records_failures",
      points: 20,
    },
    {
      id: "workers",
      name: "Exactly the worker count",
      description:
        "With three workers held in process(), exactly three items are in progress at once; workers=0 raises ValueError.",
      visibility: "public",
      testId: "queue_drain_uses_the_worker_count",
      points: 15,
    },
    {
      id: "accounting",
      name: "task_done() for every item",
      description:
        "After a failed item, join() still returns at once: every get() was matched by task_done().",
      visibility: "public",
      testId: "queue_drain_task_done_accounting",
      points: 15,
    },
    {
      id: "cancel",
      name: "Cancellation cleans up",
      description:
        "Cancelling drain() cancels both busy workers, waits for them and propagates; no task is left running.",
      visibility: "hidden",
      testId: "queue_drain_cancellation_cleans_up",
      points: 20,
    },
  ],
  tags: [
    "backpressure",
    "asyncio-queue",
    "bounded-queue",
    "task-done",
    "worker-shutdown",
  ],
});
