import { SimulationSchema } from "../../schemas/simulation";

/** Wait for the Signal: Coordinating Tasks with asyncio.Condition (issue 334). */
export const waitForTheSignalSimulation = SimulationSchema.parse({
  id: "sim-wait-for-the-signal",
  title: "Quorum at the Signal Fire",
  description:
    "Three tasks wait for two healthy replicas: a duplicate report, a notification that changes nothing, a cancelled waiter, a timeout, and a quorum that fails right after it forms.",
  category: "concurrency",
  initialState:
    "A health board protects a set of healthy replica names with an asyncio.Condition. Three tasks wait for at least two healthy replicas, each with a 1-second bound.",
  learningObjective:
    "See why waiters re-check predicates, why state must be tracked by identity, and what a satisfied predicate does not promise.",
  steps: [
    {
      id: "duplicate",
      title: "The same replica, twice",
      description:
        "r1 reports healthy, then reports again. A counter-based board would now read 2.",
      systemState:
        "WAITING: the set holds {r1}; all three waiters re-check and keep waiting.",
      metrics: { reports: 2, healthy_replicas: 1, waiters_released: 0 },
      explanation:
        "Count replicas, not reports.",
    },
    {
      id: "spurious",
      title: "A wakeup that changes nothing",
      description:
        "notify_all wakes the waiters after a change that leaves one replica healthy.",
      systemState:
        "WAITING: each waiter reacquires the lock, re-checks, and sleeps again. The check count rises from 6 to 9.",
      metrics: { wakeups: 3, predicate_checks: 9, waiters_released: 0 },
      explanation:
        "A wakeup means 'look again', never 'go'.",
    },
    {
      id: "cancel",
      title: "A waiter is cancelled",
      description:
        "The coordinator cancels one waiter during shutdown of its request.",
      systemState:
        "CLEAN: wait() reacquires the lock even on cancellation; the finally block corrects the waiting count and releases the lock.",
      metrics: { waiting: 2, lock_held_after_cancel: 0 },
      explanation:
        "Cleanup in finally runs with the lock held, so shared counters stay right.",
    },
    {
      id: "quorum",
      title: "r2 reports healthy",
      description:
        "r2 joins. notify_all wakes the two remaining waiters.",
      systemState:
        "RELEASED: both see {r1, r2} and return a frozenset snapshot.",
      metrics: { healthy_replicas: 2, waiters_released: 2 },
      explanation:
        "notify_all wakes everyone who might now proceed; notify() could wake a waiter on a different predicate and leave the right one asleep.",
    },
    {
      id: "no-reservation",
      title: "Health changes after the wait",
      description:
        "Ten milliseconds later, r2 fails. A writer that waited for the quorum sends its write.",
      systemState:
        "FAILED WRITE: the quorum the writer saw no longer exists. It handles the failure like any other.",
      metrics: { healthy_replicas: 1, writes_failed: 1 },
      explanation:
        "A satisfied predicate is a snapshot, not a reservation.",
    },
  ],
});
