import type { Expedition } from "../schemas/expedition";
import {
  ExpeditionRunRequestSchema,
  ExpeditionRunSchema,
  type CompletedExpeditionRun,
  type ExpeditionRun,
  type ExpeditionRunRequest,
  type ExpeditionRunTest,
} from "../schemas/expedition-run";
import type { SubmissionVerdict } from "../schemas/code-runner";
import { createJsonRequest, type FetchLike } from "./http-runner";
import { abortableSleep, nextPollDelay, POLL_GIVE_UP_MS } from "./poll";
import { RunnerError } from "./runner";

/** Client for expedition runs (docs/code-runner-contract.md §8). */
export interface ExpeditionRunner {
  start(request: ExpeditionRunRequest, signal?: AbortSignal): Promise<ExpeditionRun>;
  get(runId: string, signal?: AbortSignal): Promise<ExpeditionRun>;
}

export function createHttpExpeditionRunner(baseUrl: string, fetchImpl?: FetchLike): ExpeditionRunner {
  const request = createJsonRequest(baseUrl, fetchImpl);
  return {
    async start(run, signal) {
      return request(ExpeditionRunSchema, "/v1/expedition-runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ExpeditionRunRequestSchema.parse(run)),
        signal,
      });
    },
    get(runId, signal) {
      return request(ExpeditionRunSchema, `/v1/expedition-runs/${encodeURIComponent(runId)}`, {
        method: "GET",
        signal,
      });
    },
  };
}

/** Polls a run to completion on the same schedule as submissions (contract §2.2). */
export async function pollRun(
  runner: ExpeditionRunner,
  initial: ExpeditionRun,
  {
    signal,
    onUpdate,
    sleep = abortableSleep,
    now = () => Date.now(),
  }: {
    signal?: AbortSignal;
    onUpdate?: (run: ExpeditionRun) => void;
    sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
    now?: () => number;
  } = {}
): Promise<CompletedExpeditionRun> {
  const started = now();
  let current = initial;
  while (current.status !== "completed") {
    const elapsed = now() - started;
    if (elapsed >= POLL_GIVE_UP_MS) {
      throw new RunnerError("poll-timeout", `Run ${current.runId} did not complete within ${POLL_GIVE_UP_MS} ms`);
    }
    await sleep(nextPollDelay(elapsed), signal);
    current = await runner.get(current.runId, signal);
    onUpdate?.(current);
  }
  return current;
}

const MARKER = /^\s*#\s*fake-verdict:\s*([a-z_]+)\s*$/m;

/**
 * A simulated grader for expedition runs. It NEVER executes code. Mirrors the
 * runner's FakeSandbox: `# fake-verdict: <verdict>` in any file forces that
 * verdict; a workspace identical to its starters is rejected; anything else is
 * accepted. Reports "running" on the first poll and completes on the second.
 */
export function createFakeExpeditionRunner(
  getExpedition: (id: string) => Expedition | undefined,
  { now = () => new Date() }: { now?: () => Date } = {}
): ExpeditionRunner {
  const runs = new Map<string, { polls: number; request: ExpeditionRunRequest; createdAt: string }>();

  function identity(runId: string) {
    const { request, createdAt } = runs.get(runId)!;
    const expedition = getExpedition(request.expeditionId)!;
    return { runId, expeditionId: expedition.id, stageId: request.stageId, expeditionVersion: expedition.version, createdAt };
  }

  function complete(runId: string): ExpeditionRun {
    const { request } = runs.get(runId)!;
    const expedition = getExpedition(request.expeditionId)!;
    const index = expedition.stages.findIndex((s) => s.id === request.stageId);
    const starters = new Map(expedition.stages.flatMap((s) => s.files).map((f) => [f.path, f.content]));
    const sources = Object.values(request.files).join("\n");
    const forced = MARKER.exec(sources)?.[1] as SubmissionVerdict | undefined;
    const untouched = Object.entries(request.files).every(([path, text]) => starters.get(path)?.trim() === text.trim());
    const verdict: SubmissionVerdict = forced ?? (untouched ? "rejected" : "accepted");

    const all = expedition.stages.slice(0, index + 1).flatMap((stage) => stage.tests.map((t) => ({ stage, t })));
    const ran =
      verdict === "syntax_error" || verdict === "internal_error"
        ? []
        : verdict === "timeout" || verdict === "memory_limit" || verdict === "runtime_error"
          ? all.slice(0, Math.ceil(all.length / 2))
          : all;
    const tests: ExpeditionRunTest[] = ran.map(({ stage, t }, i) => {
      const passed = verdict === "accepted" || (verdict === "rejected" && i === 0);
      const outcome = passed ? "passed" : "failed";
      return t.visibility === "hidden"
        ? { testId: t.testId, stageId: stage.id, visibility: "hidden", outcome }
        : {
            testId: t.testId,
            stageId: stage.id,
            visibility: "public",
            outcome,
            durationMs: 1,
            ...(passed ? {} : { message: `AssertionError: ${t.testId} failed (simulated)` }),
          };
    });
    return ExpeditionRunSchema.parse({
      ...identity(runId),
      status: "completed",
      completedAt: now().toISOString(),
      verdict,
      tests,
      output: { stdout: "[simulated grader] code was not executed\n", stderr: "", truncated: false },
      ...(verdict === "syntax_error" ? { message: 'File "app/main.py", line 1\nSyntaxError: invalid syntax (simulated)' } : {}),
      ...(verdict === "timeout" ? { message: `Time limit of ${expedition.timeLimitSeconds}s exceeded.` } : {}),
      ...(verdict === "memory_limit" ? { message: `Memory limit of ${expedition.memoryLimitMb} MB exceeded.` } : {}),
      limits: { timeLimitSeconds: expedition.timeLimitSeconds, memoryLimitMb: expedition.memoryLimitMb },
    });
  }

  return {
    async start(raw) {
      const request = ExpeditionRunRequestSchema.parse(raw);
      const expedition = getExpedition(request.expeditionId);
      const stage = expedition?.stages.findIndex((s) => s.id === request.stageId) ?? -1;
      if (!expedition || stage < 0) {
        throw new RunnerError("problem", "Invalid workspace", {
          type: "invalid-workspace",
          title: "Invalid workspace",
          status: 422,
          detail: "unknown expedition or stage",
        });
      }
      const editable = new Set(expedition.stages.slice(0, stage + 1).flatMap((s) => s.files.filter((f) => f.editable).map((f) => f.path)));
      const stray = Object.keys(request.files).find((path) => !editable.has(path));
      if (stray) {
        throw new RunnerError("problem", "Invalid workspace", {
          type: "invalid-workspace",
          title: "Invalid workspace",
          status: 422,
          detail: `'${stray}' is not an editable file of this stage`,
        });
      }
      const runId = crypto.randomUUID();
      runs.set(runId, { polls: 0, request, createdAt: now().toISOString() });
      return ExpeditionRunSchema.parse({ ...identity(runId), status: "queued" });
    },
    async get(runId) {
      const record = runs.get(runId);
      if (!record) {
        throw new RunnerError("problem", "Run not found", { type: "not-found", title: "Run not found", status: 404 });
      }
      record.polls += 1;
      return record.polls === 1 ? ExpeditionRunSchema.parse({ ...identity(runId), status: "running" }) : complete(runId);
    },
  };
}
