import { describe, expect, it } from "vitest";

import { runnerConfigFromEnv, runtimeEnv } from "./config";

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

  it("reads deploy-time settings and ignores anything malformed", () => {
    expect(runtimeEnv({ runner: "http", runnerUrl: "http://localhost:8000" })).toEqual({
      VITE_RUNNER: "http",
      VITE_RUNNER_URL: "http://localhost:8000",
    });
    expect(runtimeEnv(undefined)).toEqual({});
    expect(runtimeEnv({})).toEqual({});
    expect(runtimeEnv({ runner: "docker", runnerUrl: "javascript:alert(1)" })).toEqual({});
    expect(runtimeEnv({ runner: "fake", runnerUrl: 5 })).toEqual({ VITE_RUNNER: "fake" });
  });
});
