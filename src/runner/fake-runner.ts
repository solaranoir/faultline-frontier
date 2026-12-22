import {
  SubmissionRequestSchema,
  SubmissionSchema,
  SubmissionVerdictSchema,
  type Submission,
  type SubmissionVerdict,
  type TestResult,
} from "../schemas/code-runner";
import type { CodingChallenge } from "../schemas/coding-challenge";
import { RunnerError, type CodeRunner } from "./runner";

/**
 * A simulated grader for development and tests. It NEVER executes code.
 *
 * Verdict rules, in order:
 * 1. A line `# fake-verdict: <verdict>` in the source forces that verdict.
 * 2. Source identical to the starter code is "rejected" (nothing implemented).
 * 3. Anything else is "accepted".
 *
 * Each submission reports "running" on the first poll and "completed" on
 * the second, so the UI exercises its pending state.
 */
export function createFakeRunner(
  getChallenge: (id: string) => CodingChallenge | undefined | Promise<CodingChallenge | undefined>,
  { now = () => new Date() }: { now?: () => Date } = {}
): CodeRunner {
  const submissions = new Map<
    string,
    { polls: number; source: string; challenge: CodingChallenge; createdAt: string }
  >();

  function complete(id: string): Submission {
    const record = submissions.get(id)!;
    const { challenge, source } = record;
    const verdict = chooseVerdict(source, challenge);
    const tests = buildTests(challenge, verdict);
    const pointsPossible = challenge.tests.reduce((sum, t) => sum + t.points, 0);
    const pointsEarned =
      verdict === "internal_error"
        ? 0
        : tests.reduce((sum, t) => sum + t.pointsEarned, 0);

    return SubmissionSchema.parse({
      submissionId: id,
      challengeId: challenge.id,
      createdAt: record.createdAt,
      completedAt: now().toISOString(),
      status: "completed",
      verdict,
      score: Math.round((pointsEarned / pointsPossible) * 100),
      pointsEarned,
      pointsPossible,
      tests,
      output: {
        stdout: verdict === "accepted" ? "" : "[simulated grader] code was not executed\n",
        stderr: "",
        truncated: false,
      },
      message: messageFor(verdict),
      limits: {
        timeLimitSeconds: challenge.timeLimitSeconds,
        memoryLimitMb: challenge.memoryLimitMb,
      },
    });
  }

  return {
    async submit(request) {
      const { challengeId, source } = SubmissionRequestSchema.parse(request);
      const challenge = await getChallenge(challengeId);

      if (!challenge) {
        throw new RunnerError("problem", "Unknown challenge", {
          type: "unknown-challenge",
          title: "Unknown challenge",
          status: 404,
        });
      }

      const submissionId = crypto.randomUUID();
      const createdAt = now().toISOString();
      submissions.set(submissionId, { polls: 0, source, challenge, createdAt });

      return { submissionId, challengeId, createdAt, status: "queued" };
    },

    async get(submissionId) {
      const record = submissions.get(submissionId);

      if (!record) {
        throw new RunnerError("problem", "Submission not found", {
          type: "not-found",
          title: "Submission not found",
          status: 404,
        });
      }

      record.polls += 1;

      if (record.polls < 2) {
        return {
          submissionId,
          challengeId: record.challenge.id,
          createdAt: record.createdAt,
          status: "running",
        };
      }

      return complete(submissionId);
    },
  };
}

const MARKER = /^\s*#\s*fake-verdict:\s*([a-z_]+)\s*$/m;

function chooseVerdict(source: string, challenge: CodingChallenge): SubmissionVerdict {
  const forced = MARKER.exec(source)?.[1];
  const parsed = SubmissionVerdictSchema.safeParse(forced);
  if (parsed.success) return parsed.data;

  return source.trim() === challenge.starterCode.trim() ? "rejected" : "accepted";
}

function buildTests(challenge: CodingChallenge, verdict: SubmissionVerdict): TestResult[] {
  if (verdict === "syntax_error" || verdict === "internal_error") return [];

  // Timeouts and crashes report only the tests that finished: here, the first half.
  const finished =
    verdict === "timeout" || verdict === "memory_limit" || verdict === "runtime_error"
      ? challenge.tests.slice(0, Math.ceil(challenge.tests.length / 2))
      : challenge.tests;

  return finished.map((test, index) => {
    // "rejected" fails every test except the first, so feedback has both kinds.
    const passed = verdict === "accepted" || (verdict === "rejected" && index === 0 && challenge.tests.length > 1);

    if (test.visibility === "hidden") {
      return {
        testId: test.testId,
        visibility: "hidden" as const,
        outcome: passed ? ("passed" as const) : ("failed" as const),
        pointsEarned: passed ? test.points : 0,
        pointsPossible: test.points,
      };
    }

    return {
      testId: test.testId,
      visibility: "public" as const,
      outcome: passed ? ("passed" as const) : ("failed" as const),
      pointsEarned: passed ? test.points : 0,
      pointsPossible: test.points,
      durationMs: 1,
      ...(passed
        ? {}
        : { message: `AssertionError: ${test.description} (simulated failure)` }),
    };
  });
}

function messageFor(verdict: SubmissionVerdict): string | undefined {
  switch (verdict) {
    case "syntax_error":
      return 'File "solution.py", line 1\nSyntaxError: invalid syntax (simulated)';
    case "timeout":
      return "Time limit exceeded (simulated).";
    case "memory_limit":
      return "Memory limit exceeded (simulated).";
    case "runtime_error":
      return "Your code exited before all tests finished (simulated).";
    default:
      return undefined;
  }
}
