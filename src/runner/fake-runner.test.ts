import { describe, expect, it } from "vitest";

import { staleMarshalChallenge } from "../content/challenges/stale-marshal";
import {
  SubmissionSchema,
  SubmissionVerdictSchema,
  type Submission,
} from "../schemas/code-runner";
import { createFakeRunner } from "./fake-runner";
import { RunnerError } from "./runner";

const challenge = staleMarshalChallenge;

async function run(source: string): Promise<Extract<Submission, { status: "completed" }>> {
  const runner = createFakeRunner((id) => (id === challenge.id ? challenge : undefined));
  const queued = await runner.submit({ challengeId: challenge.id, source });
  expect(queued.status).toBe("queued");
  expect((await runner.get(queued.submissionId)).status).toBe("running");
  const completed = await runner.get(queued.submissionId);
  if (completed.status !== "completed") throw new Error("expected completion");
  return completed;
}

describe("createFakeRunner", () => {
  it("rejects unchanged starter code", async () => {
    const result = await run(challenge.starterCode);
    expect(result.verdict).toBe("rejected");
    expect(result.score).toBeLessThan(100);
  });

  it("accepts changed code", async () => {
    const result = await run(challenge.starterCode + "\n# done");
    expect(result.verdict).toBe("accepted");
    expect(result.score).toBe(100);
  });

  it.each(SubmissionVerdictSchema.options)(
    "produces a contract-valid %s result when forced",
    async (verdict) => {
      const result = await run(`# fake-verdict: ${verdict}\n`);
      expect(result.verdict).toBe(verdict);
      expect(SubmissionSchema.safeParse(result).success).toBe(true);
      for (const test of result.tests) {
        if (test.visibility === "hidden") expect(test).not.toHaveProperty("message");
      }
    }
  );

  it("reports unknown challenges as a problem", async () => {
    const runner = createFakeRunner(() => undefined);
    const error = await runner
      .submit({ challengeId: "nope", source: "" })
      .catch((caught: unknown) => caught);
    expect((error as RunnerError).problem?.type).toBe("unknown-challenge");
  });
});
