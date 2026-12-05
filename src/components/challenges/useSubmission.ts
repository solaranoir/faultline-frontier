import { useCallback, useEffect, useRef, useState } from "react";

import type { Submission } from "../../schemas/code-runner";
import { pollUntilComplete, type PollOptions } from "../../runner/poll";
import type { CodeRunner } from "../../runner/runner";

export type SubmissionState =
  | { phase: "idle" }
  | { phase: "submitting" }
  | { phase: "pending"; submission: Submission }
  | { phase: "completed"; submission: Submission }
  | { phase: "failed"; error: unknown };

/**
 * Submits source to a runner and polls until completion. Starting a new
 * submission or unmounting aborts any in-flight request or poll.
 */
export function useSubmission(
  runner: CodeRunner | null,
  pollOptions: Pick<PollOptions, "sleep" | "now"> = {}
) {
  const [state, setState] = useState<SubmissionState>({ phase: "idle" });
  const controllerRef = useRef<AbortController | null>(null);
  const pollOptionsRef = useRef(pollOptions);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const submit = useCallback(
    async (challengeId: string, source: string) => {
      if (!runner) return;

      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      const { signal } = controller;

      setState({ phase: "submitting" });

      try {
        const initial = await runner.submit({ challengeId, source }, signal);
        if (signal.aborted) return;
        setState({ phase: "pending", submission: initial });

        const completed = await pollUntilComplete(runner, initial, {
          ...pollOptionsRef.current,
          signal,
          onUpdate: (submission) => {
            if (!signal.aborted && submission.status !== "completed") {
              setState({ phase: "pending", submission });
            }
          },
        });

        if (!signal.aborted) {
          setState({ phase: "completed", submission: completed });
        }
      } catch (error) {
        if (!signal.aborted) {
          setState({ phase: "failed", error });
        }
      }
    },
    [runner]
  );

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    setState({ phase: "idle" });
  }, []);

  return { state, submit, reset };
}
