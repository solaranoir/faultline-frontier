import { describe, expect, it, vi } from "vitest";

import type { Submission } from "../schemas/code-runner";
import {
  POLL_GIVE_UP_MS,
  abortableSleep,
  nextPollDelay,
  pollUntilComplete,
} from "./poll";
import { RunnerError, type CodeRunner } from "./runner";

const base = {
  submissionId: "5f0c6a3e-9c1f-4d61-8f3e-2b7a1c9d4e10",
  challengeId: "c",
  createdAt: "2026-12-03T18:00:00.000Z",
};

const pending: Submission = { ...base, status: "running" };
const done = { ...base, status: "completed" } as unknown as Submission;

function fakeClock() {
  let time = 0;
  return {
    now: () => time,
    sleep: vi.fn(async (ms: number) => {
      time += ms;
    }),
  };
}

describe("nextPollDelay", () => {
  it("polls every 500 ms for 5 s, then every 2 s", () => {
    expect(nextPollDelay(0)).toBe(500);
    expect(nextPollDelay(4_999)).toBe(500);
    expect(nextPollDelay(5_000)).toBe(2_000);
  });
});

describe("pollUntilComplete", () => {
  it("returns immediately when already complete", async () => {
    const runner = { submit: vi.fn(), get: vi.fn() } as unknown as CodeRunner;
    expect(await pollUntilComplete(runner, done)).toBe(done);
    expect(runner.get).not.toHaveBeenCalled();
  });

  it("polls until completion and reports updates", async () => {
    const clock = fakeClock();
    const get = vi
      .fn()
      .mockResolvedValueOnce(pending)
      .mockResolvedValueOnce(done);
    const onUpdate = vi.fn();

    const result = await pollUntilComplete(
      { submit: vi.fn(), get },
      { ...base, status: "queued" },
      { ...clock, onUpdate }
    );

    expect(result).toBe(done);
    expect(get).toHaveBeenCalledTimes(2);
    expect(onUpdate).toHaveBeenCalledTimes(2);
    expect(clock.sleep.mock.calls.map(([ms]) => ms)).toEqual([500, 500]);
  });

  it("gives up after 60 s", async () => {
    const clock = fakeClock();
    const get = vi.fn().mockResolvedValue(pending);

    const error = await pollUntilComplete(
      { submit: vi.fn(), get },
      pending,
      clock
    ).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(RunnerError);
    expect((error as RunnerError).kind).toBe("poll-timeout");
    expect(clock.now()).toBeGreaterThanOrEqual(POLL_GIVE_UP_MS);
    // 10 fast polls in the first 5 s, then 2 s polls until 60 s.
    expect(get).toHaveBeenCalledTimes(10 + 28);
  });
});

describe("abortableSleep", () => {
  it("rejects when aborted", async () => {
    const controller = new AbortController();
    const sleeping = abortableSleep(10_000, controller.signal);
    controller.abort(new Error("stop"));
    await expect(sleeping).rejects.toThrow("stop");
  });
});
