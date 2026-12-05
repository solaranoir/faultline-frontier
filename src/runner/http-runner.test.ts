import { describe, expect, it, vi } from "vitest";

import { createHttpRunner } from "./http-runner";
import { RunnerError, describeRunnerError } from "./runner";

const queued = {
  submissionId: "5f0c6a3e-9c1f-4d61-8f3e-2b7a1c9d4e10",
  challengeId: "challenge-stale-marshal",
  createdAt: "2026-12-03T18:00:00.000Z",
  status: "queued",
};

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("createHttpRunner", () => {
  it("posts only challengeId and source", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(202, queued));
    const runner = createHttpRunner("https://runner.test/", fetchMock);

    const result = await runner.submit({
      challengeId: "challenge-stale-marshal",
      source: "pass",
    });

    expect(result).toEqual(queued);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://runner.test/v1/submissions");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      challengeId: "challenge-stale-marshal",
      source: "pass",
    });
  });

  it("encodes submission ids in poll URLs", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, queued));
    await createHttpRunner("https://runner.test", fetchMock).get("a/b");
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://runner.test/v1/submissions/a%2Fb"
    );
  });

  it("turns problem details into a RunnerError", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(429, {
        type: "rate-limited",
        title: "Too many submissions",
        status: 429,
        retryAfterSeconds: 12,
      })
    );

    const error = await createHttpRunner("https://runner.test", fetchMock)
      .submit({ challengeId: "c", source: "" })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(RunnerError);
    expect((error as RunnerError).kind).toBe("problem");
    expect(describeRunnerError(error)).toBe(
      "Too many submissions. Try again in 12 seconds."
    );
  });

  it("rejects responses that break the contract", async () => {
    const leaky = {
      ...queued,
      status: "completed",
      completedAt: "2026-12-03T18:00:01.000Z",
      verdict: "accepted",
      score: 100,
      pointsEarned: 10,
      pointsPossible: 10,
      tests: [
        {
          testId: "t",
          visibility: "hidden",
          outcome: "passed",
          pointsEarned: 10,
          pointsPossible: 10,
          message: "expected 8",
        },
      ],
      output: { stdout: "", stderr: "", truncated: false },
      limits: { timeLimitSeconds: 5, memoryLimitMb: 128 },
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, leaky));

    const error = await createHttpRunner("https://runner.test", fetchMock)
      .get(queued.submissionId)
      .catch((caught: unknown) => caught);

    expect((error as RunnerError).kind).toBe("invalid-response");
  });

  it("reports network failures", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await createHttpRunner("https://runner.test", fetchMock)
      .get(queued.submissionId)
      .catch((caught: unknown) => caught);

    expect((error as RunnerError).kind).toBe("network");
  });

  it("rethrows aborts unchanged", async () => {
    const controller = new AbortController();
    controller.abort();
    const abortError = new DOMException("Aborted", "AbortError");
    const fetchMock = vi.fn().mockRejectedValue(abortError);

    await expect(
      createHttpRunner("https://runner.test", fetchMock).get("x", controller.signal)
    ).rejects.toBe(abortError);
  });
});
