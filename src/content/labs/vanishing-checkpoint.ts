import type { LabDefinition } from "../../schemas/lab";

export const vanishingCheckpointLab: LabDefinition = {
  id: "checkpoint-paradox-lab",
  lessonSlug: "vanishing-checkpoint",
  title: "The Checkpoint Paradox",
  summary:
    "A consumer reads a log of events, applies each event's effect to a database, and records a checkpoint so that it can resume after a crash. It crashes about three times a minute. Each worker handles about 20 events a second, and 30 arrive. Keep up without losing or repeating a single effect.",
  model: { id: "checkpoint-paradox", version: 1 },
  seed: 44,
  durationMs: 60_000,
  initialControls: {
    eventsPerSecond: 30,
    workers: 1,
    mode: "after",
    checkpointEvery: 10,
    commitRule: "highest",
    dedup: "no",
    crashesPerMinute: 3,
  },
  highlights: ["lost", "duplicates", "lag"],
  goals: [
    { id: "no-lost-events", description: "No lost events", metric: "lost", comparison: "<=", value: 0 },
    { id: "no-duplicates", description: "No duplicate effects", metric: "duplicates", comparison: "<=", value: 0 },
    { id: "keeps-up", description: "Lag at or under 50 events at the end", metric: "lag", comparison: "<=", value: 50 },
  ],
  experiments: [
    "Run the defaults. Each crash replays everything since the last checkpoint, so effects repeat, and one worker cannot keep up.",
    "Move the checkpoint to when events are read. Duplicates disappear, but every crash now loses the events that were read and not yet applied.",
    "Put the checkpoint in the same transaction as the effect. With one worker, nothing is lost or repeated, but the lag still grows.",
    "Add workers. With four workers and the highest-finished rule, a crash can lose an event that was still in flight below the checkpoint. Switch to the contiguous rule.",
    "With several workers, events that finished past a gap replay after a crash even with contiguous commits. Turn on the applied-events table to make replays harmless.",
  ],
};
