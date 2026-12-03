import type { Submission } from "../schemas/code-runner";
import { RunnerError, type CodeRunner } from "./runner";

/** Polling schedule from docs/code-runner-contract.md section 2.2. */
export const POLL_FAST_INTERVAL_MS = 500;
export const POLL_FAST_WINDOW_MS = 5_000;
export const POLL_SLOW_INTERVAL_MS = 2_000;
export const POLL_GIVE_UP_MS = 60_000;

export function nextPollDelay(elapsedMs: number): number {
  return elapsedMs < POLL_FAST_WINDOW_MS
    ? POLL_FAST_INTERVAL_MS
    : POLL_SLOW_INTERVAL_MS;
}

export type PollOptions = {
  signal?: AbortSignal;
  onUpdate?: (submission: Submission) => void;
  /** Injectable for tests. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  now?: () => number;
};

export function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timer);
      reject(signal!.reason);
    }

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Polls until the submission completes, following the contract's backoff.
 * Throws RunnerError("poll-timeout") after POLL_GIVE_UP_MS.
 */
export async function pollUntilComplete(
  runner: CodeRunner,
  initial: Submission,
  {
    signal,
    onUpdate,
    sleep = abortableSleep,
    now = () => Date.now(),
  }: PollOptions = {}
): Promise<Submission> {
  const started = now();
  let current = initial;

  while (current.status !== "completed") {
    const elapsed = now() - started;

    if (elapsed >= POLL_GIVE_UP_MS) {
      throw new RunnerError(
        "poll-timeout",
        `Submission ${current.submissionId} did not complete within ${POLL_GIVE_UP_MS} ms`
      );
    }

    await sleep(nextPollDelay(elapsed), signal);
    current = await runner.get(current.submissionId, signal);
    onUpdate?.(current);
  }

  return current;
}
