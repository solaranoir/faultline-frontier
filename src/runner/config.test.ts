import { describe, expect, it } from "vitest";

import { runnerConfigFromEnv } from "./config";

describe("runnerConfigFromEnv", () => {
  it("is disabled by default", () => {
    expect(runnerConfigFromEnv({})).toEqual({ mode: "disabled", runner: null });
  });

  it("requires a URL for http mode", () => {
    expect(runnerConfigFromEnv({ VITE_RUNNER: "http" }).mode).toBe("disabled");
    expect(
      runnerConfigFromEnv({ VITE_RUNNER: "http", VITE_RUNNER_URL: "https://r.test" }).mode
    ).toBe("http");
  });

  it("supports the simulated grader", () => {
    const config = runnerConfigFromEnv({ VITE_RUNNER: "fake" });
    expect(config.mode).toBe("fake");
    expect(config.runner).not.toBeNull();
  });
});
