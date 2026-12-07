import { z } from "zod";

/**
 * Wire contract between the frontend and the code-runner API.
 * See docs/code-runner-contract.md for semantics and trust boundaries.
 *
 * The frontend parses every response with these schemas: the API is a
 * separate service, and its responses are validated rather than trusted.
 */

/** Maximum submitted source size, in bytes of UTF-8. Enforced server-side. */
export const MAX_SOURCE_BYTES = 64 * 1024;

/** Maximum captured stdout/stderr per submission, in characters. */
export const MAX_OUTPUT_CHARS = 16 * 1024;

// ---------------------------------------------------------------------------
// Request
// ---------------------------------------------------------------------------

/**
 * POST /v1/submissions
 *
 * The client sends only the challenge id and source code. Tests, time
 * limits and memory limits are looked up server-side from the challenge id;
 * anything the client could send about them would be untrusted.
 */
export const SubmissionRequestSchema = z
  .object({
    challengeId: z.string().min(1).max(128),
    source: z
      .string()
      .refine(
        (source) => new TextEncoder().encode(source).length <= MAX_SOURCE_BYTES,
        { message: `Source must be at most ${MAX_SOURCE_BYTES} bytes` }
      ),
  })
  .strict();

// ---------------------------------------------------------------------------
// Response
// ---------------------------------------------------------------------------

export const SubmissionStatusSchema = z.enum([
  "queued",
  "running",
  "completed",
]);

/**
 * Overall outcome of a completed submission.
 *
 * - accepted:       every test passed
 * - rejected:       ran to completion, at least one test failed
 * - syntax_error:   the source could not be compiled; no tests ran
 * - timeout:        wall-clock or CPU limit exceeded; sandbox was killed
 * - memory_limit:   memory limit exceeded; sandbox was killed
 * - runtime_error:  the sandbox exited abnormally outside of a test
 *                   (e.g. import-time exception, sys.exit, crash)
 * - internal_error: the platform failed; not the learner's fault, and the
 *                   attempt must not count against them
 */
export const SubmissionVerdictSchema = z.enum([
  "accepted",
  "rejected",
  "syntax_error",
  "timeout",
  "memory_limit",
  "runtime_error",
  "internal_error",
]);

export const TestOutcomeSchema = z.enum(["passed", "failed", "error", "skipped"]);

/**
 * Result for a public test. Includes learner-facing feedback.
 */
const PublicTestResultSchema = z
  .object({
    testId: z.string().min(1),
    visibility: z.literal("public"),
    outcome: TestOutcomeSchema,
    pointsEarned: z.number().int().nonnegative(),
    pointsPossible: z.number().int().positive(),
    durationMs: z.number().nonnegative(),
    /** Assertion message or sanitized traceback. Absent when passed. */
    message: z.string().max(MAX_OUTPUT_CHARS).optional(),
  })
  .strict();

/**
 * Result for a hidden test. Reports outcome only: no message, so a failing
 * hidden test cannot leak its inputs or expected values.
 */
const HiddenTestResultSchema = z
  .object({
    testId: z.string().min(1),
    visibility: z.literal("hidden"),
    outcome: TestOutcomeSchema,
    pointsEarned: z.number().int().nonnegative(),
    pointsPossible: z.number().int().positive(),
  })
  .strict();

export const TestResultSchema = z
  .discriminatedUnion("visibility", [
    PublicTestResultSchema,
    HiddenTestResultSchema,
  ])
  .refine((result) => result.pointsEarned <= result.pointsPossible, {
    message: "pointsEarned cannot exceed pointsPossible",
  });

const SubmissionIdentitySchema = {
  submissionId: z.string().uuid(),
  challengeId: z.string().min(1),
  createdAt: z.string().datetime(),
};

const PendingSubmissionSchema = z
  .object({
    ...SubmissionIdentitySchema,
    status: z.enum(["queued", "running"]),
  })
  .strict();

const CompletedSubmissionSchema = z
  .object({
    ...SubmissionIdentitySchema,
    status: z.literal("completed"),
    completedAt: z.string().datetime(),
    verdict: SubmissionVerdictSchema,
    /** 0–100, rounded. Always 0 for internal_error. */
    score: z.number().int().min(0).max(100),
    pointsEarned: z.number().int().nonnegative(),
    pointsPossible: z.number().int().positive(),
    /** Empty when no tests ran (syntax_error, timeout before tests, etc.). */
    tests: z.array(TestResultSchema),
    /** Truncated learner stdout/stderr. Treated as untrusted text by the UI. */
    output: z
      .object({
        stdout: z.string().max(MAX_OUTPUT_CHARS),
        stderr: z.string().max(MAX_OUTPUT_CHARS),
        truncated: z.boolean(),
      })
      .strict(),
    /** Learner-facing explanation for non-test verdicts, e.g. a syntax error. */
    message: z.string().max(MAX_OUTPUT_CHARS).optional(),
    limits: z
      .object({
        timeLimitSeconds: z.number().positive(),
        memoryLimitMb: z.number().int().positive(),
      })
      .strict(),
  })
  .strict()
  .refine(
    (submission) => submission.pointsEarned <= submission.pointsPossible,
    { message: "pointsEarned cannot exceed pointsPossible" }
  )
  .refine(
    (submission) =>
      submission.verdict !== "accepted" ||
      (submission.tests.length > 0 &&
        submission.tests.every((test) => test.outcome === "passed")),
    { message: "accepted requires every test to pass" }
  )
  .refine(
    (submission) =>
      submission.verdict !== "internal_error" || submission.score === 0,
    { message: "internal_error must report a score of 0" }
  );

/**
 * Body of 202 (POST /v1/submissions) and 200 (GET /v1/submissions/{id}).
 */
export const SubmissionSchema = z.union([
  PendingSubmissionSchema,
  CompletedSubmissionSchema,
]);

// ---------------------------------------------------------------------------
// Errors (RFC 9457 problem details)
// ---------------------------------------------------------------------------

export const ProblemTypeSchema = z.enum([
  "invalid-request",
  "unknown-challenge",
  "source-too-large",
  "rate-limited",
  "not-found",
  "service-unavailable",
  // Expedition runs (contract §8): a workspace that doesn't fit its stage.
  "invalid-workspace",
]);

export const ProblemSchema = z.object({
  type: ProblemTypeSchema,
  title: z.string().min(1),
  status: z.number().int().min(400).max(599),
  detail: z.string().optional(),
  /** Seconds; present on rate-limited and service-unavailable. */
  retryAfterSeconds: z.number().int().positive().optional(),
});

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SubmissionRequest = z.infer<typeof SubmissionRequestSchema>;
export type SubmissionStatus = z.infer<typeof SubmissionStatusSchema>;
export type SubmissionVerdict = z.infer<typeof SubmissionVerdictSchema>;
export type TestOutcome = z.infer<typeof TestOutcomeSchema>;
export type TestResult = z.infer<typeof TestResultSchema>;
export type Submission = z.infer<typeof SubmissionSchema>;
export type Problem = z.infer<typeof ProblemSchema>;
