import { useEffect, useState } from "react";

type Manual = typeof import("./lesson-manual");

let loaded: Manual | undefined;
let pending: Promise<Manual> | undefined;

function loadManual(): Promise<Manual> {
  if (loaded) return Promise.resolve(loaded);
  pending ??= import("./lesson-manual").then(
    (manual) => (loaded = manual),
    (error) => {
      pending = undefined; // let a retry try again
      throw error;
    },
  );
  return pending;
}

/** The Field Manual's code, loaded once (issue 405). */
export function useLessonManual(): { manual: Manual | undefined; failed: boolean; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [manual, setManual] = useState<Manual | undefined>(loaded);
  const [failedAttempt, setFailedAttempt] = useState<number | undefined>();

  useEffect(() => {
    if (manual) return;
    let current = true;
    loadManual().then(
      (loadedManual) => current && setManual(loadedManual),
      () => current && setFailedAttempt(attempt),
    );
    return () => {
      current = false;
    };
  }, [manual, attempt]);

  return { manual, failed: !manual && failedAttempt === attempt, retry: () => setAttempt((n) => n + 1) };
}

/** Tests only: provide the manual up front, as the test setup does for module content. */
export function primeLessonManual(manual: Manual | undefined): void {
  loaded = manual;
  pending = undefined;
}
