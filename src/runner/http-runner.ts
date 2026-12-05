import type { z } from "zod";

import {
  ProblemSchema,
  SubmissionRequestSchema,
  SubmissionSchema,
  type Submission,
  type SubmissionRequest,
} from "../schemas/code-runner";
import { RunnerError, type CodeRunner } from "./runner";

type FetchLike = typeof fetch;

/** Talks to the runner API described in docs/code-runner-contract.md. */
export function createHttpRunner(
  baseUrl: string,
  fetchImpl: FetchLike = (...args) => fetch(...args)
): CodeRunner {
  const root = baseUrl.replace(/\/+$/, "");

  async function request(
    path: string,
    init: RequestInit
  ): Promise<Submission> {
    let response: Response;

    try {
      response = await fetchImpl(`${root}${path}`, {
        ...init,
        headers: {
          Accept: "application/json, application/problem+json",
          ...init.headers,
        },
      });
    } catch (error) {
      if (init.signal?.aborted) throw error;
      throw new RunnerError("network", String(error));
    }

    const body: unknown = await response.json().catch(() => undefined);

    if (!response.ok) {
      const problem = ProblemSchema.safeParse(body);
      if (problem.success) {
        throw new RunnerError("problem", problem.data.title, problem.data);
      }
      throw new RunnerError(
        "invalid-response",
        `HTTP ${response.status} without a valid problem body`
      );
    }

    return parseOrThrow(SubmissionSchema, body);
  }

  return {
    submit(submission: SubmissionRequest, signal?: AbortSignal) {
      const payload = SubmissionRequestSchema.parse(submission);
      return request("/v1/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal,
      });
    },

    get(submissionId: string, signal?: AbortSignal) {
      return request(
        `/v1/submissions/${encodeURIComponent(submissionId)}`,
        { method: "GET", signal }
      );
    },
  };
}

function parseOrThrow<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new RunnerError("invalid-response", result.error.message);
  }
  return result.data;
}
