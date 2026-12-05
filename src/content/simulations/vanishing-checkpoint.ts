import { SimulationSchema } from "../../schemas/simulation";

export const vanishingCheckpointSimulation = SimulationSchema.parse({
  id: "sim-vanishing-checkpoint-01",
  title: "The Checkpoint Paradox",
  description:
    "Crash one consumer at different moments while it processes ten events, and watch events disappear, repeat, or survive depending on when the checkpoint moves.",
  category: "messaging",
  initialState:
    "A worker processes events 1 to 10 in order. Each event adds to a balance in SQLite; a progress row records the last completed offset. It has finished events 1 to 5, and the checkpoint says 5.",
  learningObjective:
    "See that a checkpoint is a claim about durable progress, and that what a crash costs depends on where the checkpoint commits relative to the effect.",
  steps: [
    {
      id: "checkpoint-first",
      title: "Checkpoint first, then crash",
      description:
        "The worker sets the checkpoint to 6, then crashes before event 6's balance update commits. The restart reads the checkpoint and begins at event 7.",
      systemState: "LOST: event 6 never happened, but the checkpoint says it did.",
      metrics: { checkpoint: 6, effects_applied: 5, events_lost: 1, duplicates: 0 },
      explanation: "A checkpoint that runs ahead of the effect turns a crash into silent data loss.",
    },
    {
      id: "effect-first",
      title: "Effect first, no deduplication",
      description:
        "The worker commits event 6's balance update, then crashes before the checkpoint moves. The restart begins at event 6 again.",
      systemState: "DUPLICATED: event 6 is added to the balance twice.",
      metrics: { checkpoint: 6, effects_applied: 7, events_lost: 0, duplicates: 1 },
      explanation: "Committing the effect first is safe only if replaying it is harmless.",
    },
    {
      id: "effect-first-dedupe",
      title: "Effect first, with an applied-events table",
      description:
        "Same crash, but event 6's ID was recorded in an applied table in the effect's transaction. The replay finds it and only advances the checkpoint.",
      systemState: "CORRECT: event 6 is applied once; the replay costs one lookup.",
      metrics: { checkpoint: 6, effects_applied: 6, events_lost: 0, duplicates: 0 },
      explanation: "This is the design to use when the checkpoint lives somewhere else, such as a broker offset.",
    },
    {
      id: "atomic",
      title: "Effect and checkpoint in one transaction",
      description:
        "The worker writes event 6's balance update and the checkpoint, then crashes before COMMIT. Both roll back together.",
      systemState: "CORRECT: the checkpoint still said 5, so the restart processed event 6 exactly once.",
      metrics: { checkpoint: 6, effects_applied: 6, events_lost: 0, duplicates: 0 },
      explanation: "When the checkpoint and the effect share a database, there is no moment between them to crash in.",
    },
    {
      id: "out-of-order",
      title: "Two workers, one finishes early",
      description:
        "Event 6 is done and checkpointed. Workers process events 7 and 8 concurrently. Event 8 finishes first. The consumer is tempted to checkpoint 8, then crashes while 7 is still running.",
      systemState: "HELD AT 6: the tracker refuses to pass unfinished event 7, so the restart replays 7 and 8.",
      metrics: { events_finished: 7, checkpoint: 6, replayed: 2, events_lost: 0 },
      explanation: "Commit only through a contiguous range of finished events; replay of 8 is safe because it is deduplicated.",
    },
  ],
});
