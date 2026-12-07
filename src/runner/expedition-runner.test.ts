import { describe, expect, it, vi } from "vitest";

import { getExpedition } from "../content/expeditions";
import {
  createFakeExpeditionRunner,
  createHttpExpeditionRunner,
  pollRun,
  type ExpeditionRunner,
} from "./expedition-runner";
import { RunnerError } from "./runner";
import runs from "../../services/runner/contract/expedition-runs.json";

const land = getExpedition("expedition-land-office")!;
const request = { expeditionId: land.id, stageId: "stage-2-ledger", files: { "app/main.py": "# mine" } };

const json = (status: number, body: unknown, type = "application/json") =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": type } });

describe("HTTP expedition runner", () => {
  it("posts the workspace and polls the run", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json(202, runs.queued))
      .mockResolvedValueOnce(json(200, runs.rejected));
    const runner = createHttpExpeditionRunner("https://runner.test/", fetch);

    const queued = await runner.start(request);
    expect(queued.status).toBe("queued");
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://runner.test/v1/expedition-runs");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual(request);

    const done = await runner.get(queued.runId);
    expect(done.status).toBe("completed");
    expect(fetch.mock.calls[1][0]).toBe(`https://runner.test/v1/expedition-runs/${queued.runId}`);
  });

  it("turns a problem into a RunnerError and refuses unreadable bodies", async () => {
    const problem = { type: "invalid-workspace", title: "Invalid workspace", status: 422, detail: "'x' is not editable" };
    const runner = createHttpExpeditionRunner(
      "https://runner.test",
      vi.fn().mockResolvedValueOnce(json(422, problem, "application/problem+json")).mockResolvedValueOnce(json(200, { status: "nope" }))
    );
    await expect(runner.start(request)).rejects.toMatchObject({ kind: "problem", problem });
    await expect(runner.get("x")).rejects.toMatchObject({ kind: "invalid-response" });
  });

  it("refuses to send an unsafe path", async () => {
    const fetch = vi.fn();
    const runner = createHttpExpeditionRunner("https://runner.test", fetch);
    await expect(runner.start({ ...request, files: { "../app/main.py": "x" } })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("fake expedition runner", () => {
  const fake = () => createFakeExpeditionRunner(getExpedition);
  const finish = async (runner: ExpeditionRunner, files: Record<string, string>, stageId = "stage-2-ledger") => {
    const queued = await runner.start({ expeditionId: land.id, stageId, files });
    return pollRun(runner, queued, { sleep: async () => {} });
  };

  it("accepts changed code, running every test of stages 1 to N", async () => {
    const run = await finish(fake(), { "app/main.py": "# mine" });
    expect(run.verdict).toBe("accepted");
    expect(new Set(run.tests.map((t) => t.stageId))).toEqual(new Set(["stage-1-office", "stage-2-ledger"]));
    expect(run.tests).toHaveLength(8);
    expect(run.tests.filter((t) => t.visibility === "hidden").every((t) => !("message" in t))).toBe(true);
  });

  it("rejects an untouched workspace and honours fake-verdict markers", async () => {
    const starter = land.stages[0].files.find((f) => f.path === "app/main.py")!.content;
    expect((await finish(fake(), { "app/main.py": starter })).verdict).toBe("rejected");
    expect((await finish(fake(), { "app/main.py": "# fake-verdict: timeout" })).verdict).toBe("timeout");
    expect((await finish(fake(), { "app/main.py": "# fake-verdict: syntax_error" })).tests).toEqual([]);
  });

  it("refuses read-only files and unknown stages, as the runner does", async () => {
    await expect(fake().start({ expeditionId: land.id, stageId: "stage-2-ledger", files: { "app/db.py": "x" } })).rejects.toBeInstanceOf(
      RunnerError
    );
    await expect(fake().start({ expeditionId: land.id, stageId: "stage-9", files: {} })).rejects.toMatchObject({
      problem: { type: "invalid-workspace" },
    });
  });

  it("gives up polling after the contract's limit", async () => {
    const never: ExpeditionRunner = { start: vi.fn(), get: async () => runs.queued as never };
    let clock = 0;
    await expect(
      pollRun(never, runs.queued as never, { sleep: async (ms) => void (clock += ms), now: () => clock })
    ).rejects.toMatchObject({ kind: "poll-timeout" });
  });
});
