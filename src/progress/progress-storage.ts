
import {
  EMPTY_PROGRESS,
  ProgressSchema,
  type Progress,
} from "./progress-schema";

export const PROGRESS_STORAGE_KEY =
  "faultline-frontier:progress:v1";

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);

    if (!raw) return { ...EMPTY_PROGRESS, lessons: {} };

    const parsed: unknown = JSON.parse(raw);
    const result = ProgressSchema.safeParse(parsed);

    if (!result.success) {
      return { ...EMPTY_PROGRESS, lessons: {} };
    }

    return result.data;
  } catch {
    return { ...EMPTY_PROGRESS, lessons: {} };
  }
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

