import type { LabDefinition } from "../../schemas/lab";

// Pilot 7.4 (ticket 90, P4-06-05). The model's assumptions are in
// docs/design/phase4-models.md ("Structured cancellation"). A teaching model
// of asyncio's cancellation rules, not Python execution.

export const posseStaysTogetherLab: LabDefinition = {
  id: "posse-stays-together",
  lessonSlug: "taskgroup",
  version: 1,
  title: "The Posse Stays Together",
  summary:
    "A parent sends out four riders, and rider 1 fails partway. With independent tasks the parent hears about the failure and leaves while the other riders keep going, unwatched. With a structured scope it cancels them, waits for their cleanup, and only then leaves. Nobody should still be riding after the parent has gone.",
  model: { id: "posse-stays-together", version: 1 },
  seed: 3,
  durationMs: 20_000,
  initialControls: {
    scope: "independent",
    taskMs: 6_000,
    stepMs: 500,
    failAtMs: 1_500,
    cleanupMs: 300,
    swallowCancel: "no",
  },
  highlights: ["activeRiders", "activeAtExit", "orphanWorkMs"],
  goals: [
    { id: "none-left-behind", description: "No rider active when the parent leaves", metric: "activeAtExit", comparison: "<=", value: 0 },
    { id: "no-orphan-work", description: "No work after the parent has left", metric: "orphanWorkMs", comparison: "<=", value: 0 },
  ],
  assertions: [
    {
      kind: "safety",
      id: "no-active-after-exit",
      description: "No rider is running or cleaning up when the scope exits",
      metric: "activeAtExit",
      comparison: "<=",
      value: 0,
      assumptions: [
        "A rider cleaning up counts as active, so this also checks that every cleanup finished before the exit.",
        "Has no value until the scope exits; a scope that never exits is caught by the liveness check.",
      ],
    },
    {
      kind: "safety",
      id: "no-orphan-work",
      description: "No rider works after nobody is waiting for it",
      metric: "orphanWorkMs",
      comparison: "<=",
      value: 0,
      assumptions: ["Orphan work is rider time spent after the parent left the scope."],
    },
    {
      kind: "liveness",
      id: "scope-exits",
      description: "The parent leaves the scope within 20 s",
      metric: "scopeExited",
      comparison: ">=",
      value: 1,
      withinMs: 20_000,
      assumptions: [
        "A cancellation lands at the next await, never mid-step.",
        "A rider that catches CancelledError and works on delays the exit, and the group still waits for it.",
      ],
    },
  ],
  scenarios: [
    {
      id: "baseline",
      role: "baseline",
      label: "Nobody fails",
      description: "Rider 1's failure comes only after all the work is done, so every rider finishes and the parent leaves at 6 s.",
      controls: { scope: "independent", failAtMs: 9_500 },
    },
    {
      id: "independent",
      role: "failure",
      label: "Independent tasks",
      description: "Rider 1 fails at 1.5 s. The parent hears and leaves at once, and three riders keep working for seconds with nobody waiting for them.",
      controls: { scope: "independent" },
    },
    {
      id: "structured",
      role: "mitigation",
      label: "Structured scope (TaskGroup)",
      description: "Rider 1 fails at 1.5 s. The group cancels the other three at their next await, waits for their cleanup, then leaves with the failure.",
      controls: { scope: "structured" },
    },
  ],
  experiments: [
    "Load “Independent tasks” and run it. Note when the parent leaves and how much orphan work follows.",
    "Load “Structured scope (TaskGroup)”. The parent leaves later, but nobody is left behind.",
    "In the structured scope, make rider 4 swallow the cancellation. The checks still pass: the group waits, and the exit moves to when rider 4 finishes.",
    "Lengthen the stretch between awaits. A cancellation waits for the next await, so cleanup starts later.",
  ],
};
