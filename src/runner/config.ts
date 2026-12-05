import { getChallenge } from "../content/registry";
import { createFakeRunner } from "./fake-runner";
import { createHttpRunner } from "./http-runner";
import type { CodeRunner } from "./runner";

export type RunnerMode = "http" | "fake" | "disabled";

export type RunnerConfig = {
  mode: RunnerMode;
  runner: CodeRunner | null;
};

/** Chooses the grader from build-time environment variables. */
export function runnerConfigFromEnv(
  env: Pick<ImportMetaEnv, "VITE_RUNNER" | "VITE_RUNNER_URL"> = import.meta.env
): RunnerConfig {
  if (env.VITE_RUNNER === "http" && env.VITE_RUNNER_URL) {
    return { mode: "http", runner: createHttpRunner(env.VITE_RUNNER_URL) };
  }

  if (env.VITE_RUNNER === "fake") {
    return { mode: "fake", runner: createFakeRunner(getChallenge) };
  }

  return { mode: "disabled", runner: null };
}
