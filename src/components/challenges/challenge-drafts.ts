/**
 * Per-browser draft storage for challenge solutions. A convenience only:
 * every read and write tolerates unavailable or full storage.
 */
const PREFIX = "faultline-frontier:draft:v1:";

export function loadDraft(challengeId: string): string | null {
  try {
    return localStorage.getItem(PREFIX + challengeId);
  } catch {
    return null;
  }
}

export function saveDraft(challengeId: string, source: string): void {
  try {
    localStorage.setItem(PREFIX + challengeId, source);
  } catch {
    // Storage full or blocked: the editor keeps working without persistence.
  }
}

export function clearDraft(challengeId: string): void {
  try {
    localStorage.removeItem(PREFIX + challengeId);
  } catch {
    // Ignore.
  }
}
