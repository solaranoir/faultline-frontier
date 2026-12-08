import type { SubmissionVerdict, TestOutcome } from "../../schemas/code-runner";
import type { IconName } from "../ui/Icon";

/**
 * Verdict headings and outcome marks, shared by challenge and expedition
 * results. The title carries the verdict; the edge colour and icon repeat it.
 */
export const verdictCopy: Record<
  SubmissionVerdict,
  { title: string; tone: string; icon: IconName; iconTone: string }
> = {
  accepted: { title: "Accepted: every test passed", tone: "border-l-ff-success", icon: "check", iconTone: "text-ff-success" },
  rejected: { title: "Not yet: some tests failed", tone: "border-l-ff-warning", icon: "warning", iconTone: "text-ff-warning" },
  syntax_error: { title: "Syntax error: no tests ran", tone: "border-l-ff-danger", icon: "cross", iconTone: "text-ff-danger" },
  timeout: { title: "Time limit exceeded", tone: "border-l-ff-danger", icon: "clock", iconTone: "text-ff-danger" },
  memory_limit: { title: "Memory limit exceeded", tone: "border-l-ff-danger", icon: "cross", iconTone: "text-ff-danger" },
  runtime_error: { title: "Your code exited early", tone: "border-l-ff-danger", icon: "cross", iconTone: "text-ff-danger" },
  internal_error: {
    title: "The grader had a problem. This attempt doesn't count; please try again.",
    tone: "border-l-ff-muted",
    icon: "info",
    iconTone: "text-ff-muted",
  },
};

/** Decorative: the outcome is also given as text. */
export const outcomeIcon: Record<TestOutcome, { name: IconName; tone: string }> = {
  passed: { name: "check", tone: "text-ff-success" },
  failed: { name: "cross", tone: "text-ff-danger" },
  error: { name: "warning", tone: "text-ff-warning" },
  skipped: { name: "minus", tone: "text-ff-muted" },
};
