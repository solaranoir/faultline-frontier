import type { SubmissionVerdict, TestOutcome } from "../../schemas/code-runner";

/** Verdict headings and outcome marks, shared by challenge and expedition results. */
export const verdictCopy: Record<SubmissionVerdict, { title: string; tone: string }> = {
  accepted: { title: "Accepted: every test passed", tone: "border-emerald-400" },
  rejected: { title: "Not yet: some tests failed", tone: "border-frontier-amber" },
  syntax_error: { title: "Syntax error: no tests ran", tone: "border-red-400" },
  timeout: { title: "Time limit exceeded", tone: "border-red-400" },
  memory_limit: { title: "Memory limit exceeded", tone: "border-red-400" },
  runtime_error: { title: "Your code exited early", tone: "border-red-400" },
  internal_error: {
    title: "The grader had a problem. This attempt doesn't count; please try again.",
    tone: "border-slate-400",
  },
};

export const outcomeIcon: Record<TestOutcome, string> = {
  passed: "✓",
  failed: "✗",
  error: "!",
  skipped: "–",
};
