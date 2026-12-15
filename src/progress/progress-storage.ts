
import {
  EMPTY_PROGRESS,
  ProgressSchema,
  type Progress,
} from "./progress-schema";

export const PROGRESS_STORAGE_KEY =
  "faultline-frontier:progress:v1";

/**
 * Whether the saved progress could be read (#348, decision 3). "Unknown is
 * not zero": when storage is blocked, unreadable or invalid the learner's
 * real progress is unknown, and views that count progress (the atlas) say so
 * instead of showing zero. Nothing saved yet is `loaded`: that really is zero.
 */
export type ProgressLoadStatus = "loaded" | "unavailable";

const empty = (): Progress => ({ ...EMPTY_PROGRESS, lessons: {} });

/** Reads saved progress and reports whether it could be read. Never throws. */
export function readProgress(): { progress: Progress; status: ProgressLoadStatus } {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);

    if (!raw) return { progress: empty(), status: "loaded" };

    const parsed: unknown = JSON.parse(raw);
    const result = ProgressSchema.safeParse(parsed);

    if (!result.success) return { progress: empty(), status: "unavailable" };

    return { progress: result.data, status: "loaded" };
  } catch {
    return { progress: empty(), status: "unavailable" };
  }
}

/** Saved progress, or empty progress when it can't be read (see `readProgress`). */
export function loadProgress(): Progress {
  return readProgress().progress;
}

export function saveProgress(progress: Progress): boolean {
  try {
    localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify(ProgressSchema.parse(progress))
    );
    return true;
  } catch {
    return false;
  }
}

