import type {
  Problem,
  Submission,
  SubmissionRequest,
} from "../schemas/code-runner";

/**
 * Client-side view of the code-runner API (docs/code-runner-contract.md).
 * Implementations must validate every response against the contract schemas.
 */
export interface CodeRunner {
  submit(request: SubmissionRequest, signal?: AbortSignal): Promise<Submission>;
  get(submissionId: string, signal?: AbortSignal): Promise<Submission>;
}

export type RunnerErrorKind =
  | "problem"
  | "network"
  | "invalid-response"
  | "poll-timeout";

export class RunnerError extends Error {
  readonly kind: RunnerErrorKind;
  readonly problem?: Problem;

  constructor(kind: RunnerErrorKind, message: string, problem?: Problem) {
    super(message);
    this.name = "RunnerError";
    this.kind = kind;
    this.problem = problem;
  }
}

/** A learner-facing explanation for a runner error. */
export function describeRunnerError(error: unknown): string {
  if (!(error instanceof RunnerError)) {
    return "Something went wrong submitting your code. Please try again.";
  }

  switch (error.kind) {
    case "problem": {
      const problem = error.problem!;
      switch (problem.type) {
        case "rate-limited":
          return `Too many submissions. Try again in ${problem.retryAfterSeconds ?? 30} seconds.`;
        case "source-too-large":
          return "Your solution is too large to submit. Trim it below 64 KiB.";
        case "unknown-challenge":
          return "This challenge isn't available on the grader yet.";
        case "service-unavailable":
          return "The grader is busy right now. Please try again shortly.";
        default:
          return problem.detail ?? problem.title;
      }
    }
    case "network":
      return "Couldn't reach the grader. Check your connection and try again.";
    case "invalid-response":
      return "The grader sent a response we couldn't read. Please try again.";
    case "poll-timeout":
      return "Your submission is still running. Check back in a minute.";
  }
}
