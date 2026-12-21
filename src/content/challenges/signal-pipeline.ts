import { CodingChallengeSchema } from "../../schemas";

/** The optional Proving Grounds for Accepting Work Isn't Finishing It: The Signal Processing Pipeline (issue 322): the cumulative lab. */
export const signalPipelineChallenge = CodingChallengeSchema.parse({
  id: "challenge-signal-pipeline",
  title:
    "The Signal Processing Pipeline: Bounded, Accounted, Shut Down Cleanly",
  description:
    "Build the whole producer-queue-worker pipeline: bounded admission that blocks the producer, a fixed pool of workers, every observation accounted for once, and clean shutdown on success, source failure and cancellation.",
  difficulty: "intermediate",
  language: "python",
  pythonVersion: "3.12",
  starterCode:
    'import asyncio  # noqa: F401\nfrom collections.abc import AsyncIterator, Awaitable, Callable\nfrom contextlib import aclosing  # noqa: F401\nfrom dataclasses import dataclass, field\n\n\n@dataclass\nclass Report:\n    """Where run_pipeline() records each observation\'s outcome, by id."""\n\n    succeeded: list[int] = field(default_factory=list)\n    failed: list[int] = field(default_factory=list)\n\n\nasync def run_pipeline(\n    source: AsyncIterator[dict],\n    process: Callable[[dict], Awaitable[None]],\n    report: Report,\n    *,\n    workers: int = 2,\n    capacity: int = 5,\n) -> None:\n    """Feed observations from source through a bounded queue to workers.\n\n    - Admission: put each observation on an asyncio.Queue(maxsize=capacity),\n      waiting while it is full, so the source is not read ahead.\n    - Processing: `workers` concurrent workers await process(observation).\n      Success appends observation["id"] to report.succeeded; an Exception\n      appends it to report.failed, and the worker carries on.\n    - Normal end: when the source is exhausted, wait until every accepted\n      observation is processed, then stop the workers and wait for them.\n    - Source failure: if the source raises, finish every observation already\n      accepted, stop the workers, then re-raise the source\'s error.\n    - Cancellation: stop reading, cancel the workers, wait for them, and let\n      the cancellation propagate.\n    - Always close the source and leave no task running.\n    """\n    pass\n',
  instructions:
    'Implement run_pipeline(source, process, report, *, workers=2, capacity=5). source is an async iterator of observation dicts with an "id"; report is the Report dataclass in the starter. Put each observation on an asyncio.Queue(maxsize=capacity), waiting while it is full, so the source is never read further ahead than the queue allows. Start exactly `workers` workers; each awaits process(observation), appends the id to report.succeeded on success or to report.failed if it raises an Exception, records the outcome when it completes, and carries on. When the source is exhausted, wait until every accepted observation is processed, then stop the workers and wait for them. If the source raises, finish every observation already accepted, stop the workers, then re-raise the source\'s error. If run_pipeline() is cancelled, stop reading, cancel the workers, wait for them, and let the cancellation propagate. On every path, close the source and leave no task running. Do not change the signature or Report.',
  expectedFunction: "run_pipeline",
  hints: [
    "await queue.put() is the backpressure: the producer waits there while the queue is full.",
    "Use try/except/else/finally in the worker: task_done() goes in finally, and catch Exception, not BaseException.",
    "contextlib.aclosing(source) closes the source whether the loop ends, fails or is cancelled.",
    "Catch Exception around the producer loop to join() before re-raising; cancel and gather the workers in an outer finally.",
  ],
  timeLimitSeconds: 10,
  memoryLimitMb: 128,
  tests: [
    {
      id: "accounting",
      name: "Every observation once",
      description:
        "Twenty observations with every third failing: succeeded plus failed is exactly 0 to 19, the source is closed and no task is left running.",
      visibility: "public",
      testId: "pipeline_accounts_for_every_observation",
      points: 20,
    },
    {
      id: "bounded",
      name: "Bounded queue, blocked producer",
      description:
        "With both workers held, the source has been read exactly 8 times (2 in progress, 5 queued, 1 waiting to enter) and never more than 2 observations are in progress.",
      visibility: "public",
      testId: "pipeline_queue_is_bounded",
      points: 20,
    },
    {
      id: "params",
      name: "Workers and capacity are honored",
      description:
        "With three workers and a queue of 2, the source is read exactly 6 times while the workers are held.",
      visibility: "public",
      testId: "pipeline_honors_workers_and_capacity",
      points: 15,
    },
    {
      id: "order",
      name: "Completion order",
      description:
        "Four observations finishing in the order 2, 0, 3, 1 are recorded in that order, not in arrival order.",
      visibility: "public",
      testId: "pipeline_completion_order_is_recorded",
      points: 10,
    },
    {
      id: "source",
      name: "Source failure drains accepted work",
      description:
        "When the source fails after seven observations, all seven are accounted for, then the ConnectionError reaches the caller.",
      visibility: "public",
      testId: "pipeline_source_failure_drains_accepted",
      points: 15,
    },
    {
      id: "cancel",
      name: "Cancellation cleans up",
      description:
        "Cancelling the pipeline cancels both busy workers, closes the source, propagates, and leaves no task running.",
      visibility: "hidden",
      testId: "pipeline_cancellation_cleans_up",
      points: 20,
    },
  ],
  optional: true,
  tags: [
    "backpressure",
    "asyncio-queue",
    "async-iterators",
    "worker-shutdown",
    "accounting",
  ],
});
