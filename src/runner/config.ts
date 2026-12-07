import { getChallenge } from "../content/registry";
import { getExpeditionLazily } from "../content/expeditions/lazy";
import {
  createFakeExpeditionRunner,
  createHttpExpeditionRunner,
  type ExpeditionRunner,
} from "./expedition-runner";
import { createFakeRunner } from "./fake-runner";
import { createHttpRunner } from "./http-runner";
import type { CodeRunner } from "./runner";

export type RunnerMode = "http" | "fake" | "disabled";

export type RunnerConfig = {
  mode: RunnerMode;
  runner: CodeRunner | null;
  /** Expedition runs (contract §8); same server and mode as submissions. */
  expeditions?: ExpeditionRunner | null;
};

type RunnerEnv = Pick<ImportMetaEnv, "VITE_RUNNER" | "VITE_RUNNER_URL">;

/**
 * Settings written at deploy time by the web container (deploy/web), loaded from
 * /runtime-config.js before the app. They override the build-time values, so one
 * image can point at any runner. Anything malformed is ignored.
 */
export function runtimeEnv(
  value: unknown = (globalThis as { __FAULTLINE_CONFIG__?: unknown })
    .__FAULTLINE_CONFIG__,
): RunnerEnv {
  if (typeof value !== "object" || value === null) return {};
  const { runner, runnerUrl } = value as Record<string, unknown>;
  const env: { VITE_RUNNER?: "http" | "fake"; VITE_RUNNER_URL?: string } = {};
  if (runner === "http" || runner === "fake") env.VITE_RUNNER = runner;
  if (typeof runnerUrl === "string" && /^https?:\/\/[^\s]+$/.test(runnerUrl))
    env.VITE_RUNNER_URL = runnerUrl;
  return env;
}

/** Chooses the grader: deploy-time settings first, then build-time environment variables. */
export function runnerConfigFromEnv(
  env: RunnerEnv = { ...import.meta.env, ...runtimeEnv() },
): RunnerConfig {
  if (env.VITE_RUNNER === "http" && env.VITE_RUNNER_URL) {
    return {
      mode: "http",
      runner: createHttpRunner(env.VITE_RUNNER_URL),
      expeditions: createHttpExpeditionRunner(env.VITE_RUNNER_URL),
    };
  }

  if (env.VITE_RUNNER === "fake") {
    return {
      mode: "fake",
      runner: createFakeRunner(getChallenge),
      expeditions: createFakeExpeditionRunner(getExpeditionLazily),
    };
  }

  return { mode: "disabled", runner: null, expeditions: null };
}
