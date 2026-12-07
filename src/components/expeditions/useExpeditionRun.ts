import { useCallback, useEffect, useRef, useState } from "react";

import { pollRun, type ExpeditionRunner } from "../../runner/expedition-runner";
import type { CompletedExpeditionRun, ExpeditionRun, ExpeditionRunRequest } from "../../schemas/expedition-run";

export type RunState =
  | { phase: "idle" }
  | { phase: "submitting" }
  | { phase: "pending"; run: ExpeditionRun }
  | { phase: "completed"; run: CompletedExpeditionRun }
  | { phase: "failed"; error: unknown };

/**
 * Starts an expedition run and polls it; a new run or unmounting aborts the last.
 * `onCompleted` is called once per run that finishes.
 */
export function useExpeditionRun(
  runner: ExpeditionRunner | null | undefined,
  onCompleted?: (run: CompletedExpeditionRun) => void,
  pollOptions: { sleep?: (ms: number, signal?: AbortSignal) => Promise<void>; now?: () => number } = {}
) {
  const [state, setState] = useState<RunState>({ phase: "idle" });
  const controllerRef = useRef<AbortController | null>(null);
  const pollOptionsRef = useRef(pollOptions);
  const onCompletedRef = useRef(onCompleted);

  useEffect(() => {
    onCompletedRef.current = onCompleted;
  }, [onCompleted]);
  useEffect(() => () => controllerRef.current?.abort(), []);

  const start = useCallback(
    async (request: ExpeditionRunRequest) => {
      if (!runner) return;
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      const { signal } = controller;
      setState({ phase: "submitting" });
      try {
        const initial = await runner.start(request, signal);
        if (signal.aborted) return;
        setState({ phase: "pending", run: initial });
        const completed = await pollRun(runner, initial, {
          ...pollOptionsRef.current,
          signal,
          onUpdate: (run) => {
            if (!signal.aborted && run.status !== "completed") setState({ phase: "pending", run });
          },
        });
        if (!signal.aborted) {
          setState({ phase: "completed", run: completed });
          onCompletedRef.current?.(completed);
        }
      } catch (error) {
        if (!signal.aborted) setState({ phase: "failed", error });
      }
    },
    [runner]
  );

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    setState({ phase: "idle" });
  }, []);

  return { state, start, reset };
}
