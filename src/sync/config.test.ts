import { describe, expect, it } from "vitest";

import { logUrlFromEnv } from "./config";

describe("learner log URL", () => {
  it("prefers the deploy-time setting, then the build-time one, else offers no sync", () => {
    expect(logUrlFromEnv({ logUrl: "https://log.example.com" }, "http://localhost:8200")).toBe("https://log.example.com");
    expect(logUrlFromEnv({ logUrl: "" }, "http://localhost:8200")).toBe("http://localhost:8200");
    expect(logUrlFromEnv(undefined, undefined)).toBeNull();
  });

  it("ignores anything that isn't a plain http(s) URL", () => {
    expect(logUrlFromEnv({ logUrl: "javascript:alert(1)" }, undefined)).toBeNull();
    expect(logUrlFromEnv({ logUrl: 5 }, "ftp://x")).toBeNull();
  });
});
