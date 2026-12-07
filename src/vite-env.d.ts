/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Grader mode: "http" (real runner API), "fake" (simulated), or unset (disabled). */
  readonly VITE_RUNNER?: "http" | "fake";
  /** Base URL of the runner API when VITE_RUNNER is "http", e.g. https://runner.example.com */
  readonly VITE_RUNNER_URL?: string;
  /** Base URL of the learner log API (services/log) for optional sync. Unset: no sync. */
  readonly VITE_LOG_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
