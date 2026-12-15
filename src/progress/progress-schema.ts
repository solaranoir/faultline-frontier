
import { z } from "zod";

import { TestOutcomeSchema } from "../schemas/code-runner";

/**
 * Attempt detail (ADR 0004 §4) is additive: every new field is optional, so
 * saves from before it load unchanged. Attempts without detail are "outcome
 * only": they count as attempts but never as mistakes.
 */

/** Attempts per activity that keep their per-item detail; older ones keep the outcome only. */
export const MAX_DETAILED_ATTEMPTS = 10;

/** A client-generated UUID, the key sync merges on. */
const AttemptIdSchema = z.string().uuid();

export const QuestionAnswerSchema = z.object({
  /** Option IDs chosen; "true" or "false" for a true/false question; empty if unanswered. */
  chosen: z.array(z.string()),
  correct: z.boolean(),
});

export const QuizAttemptSchema = z.object({
  id: AttemptIdSchema.optional(),
  score: z.number().min(0).max(100),
  passed: z.boolean(),
  completedAt: z.string().datetime(),
  /** By question ID. */
  answers: z.record(z.string(), QuestionAnswerSchema).optional(),
});

/** A graded run of the module's coding challenge. Passed means "accepted". */
export const ChallengeAttemptSchema = z.object({
  id: AttemptIdSchema.optional(),
  score: z.number().int().min(0).max(100),
  passed: z.boolean(),
  verdict: z.string().min(1),
  completedAt: z.string().datetime(),
  /**
   * Outcome by test ID, as the runner reported it. A test missing here did
   * not run (for example after a timeout). Never the learner's source code.
   */
  tests: z.record(z.string(), TestOutcomeSchema).optional(),
});

/** Drops per-item detail from all but the most recent attempts. Never rejects. */
function keepRecentDetail<T extends object>(attempts: T[], ...detail: (keyof T)[]): T[] {
  const firstDetailed = attempts.length - MAX_DETAILED_ATTEMPTS;
  return attempts.map((attempt, index) => {
    if (index >= firstDetailed || !detail.some((key) => key in attempt)) return attempt;
    const outcome = { ...attempt };
    for (const key of detail) delete outcome[key];
    return outcome;
  });
}

/** Most recent lab runs kept per lesson (ADR 0003 §8). */
export const MAX_LAB_RUNS = 20;

/**
 * A finished lab run. Lab status stays separate from lesson completion
 * (7.4); these records are evidence for the Bounty Board (ADR 0003 §1).
 */
export const LabRunSchema = z.object({
  id: AttemptIdSchema.optional(),
  labId: z.string().min(1),
  model: z.object({ id: z.string().min(1), version: z.number().int().positive() }),
  seed: z.number().int(),
  /** The settings in force when the run ended. */
  controls: z.record(z.string(), z.union([z.number(), z.string()])),
  status: z.enum(["completed", "budget-exhausted", "error"]),
  goals: z.record(z.string(), z.enum(["met", "not-met", "no-data", "not-evaluated"])),
  /**
   * Each lab assertion's outcome, by id, judged on the re-executed run
   * (decision issue 372, item 3). Added in 7.6; runs saved before it, and runs
   * of labs without assertions, have none: unknown, never failed. Like quiz
   * answers, only the MAX_DETAILED_ATTEMPTS most recent runs keep them.
   */
  assertions: z.record(z.string(), z.enum(["passed", "failed", "inconclusive", "not-evaluated"])).optional(),
  traceHash: z.string().regex(/^[0-9a-f]{8}$/),
  /**
   * The faults the run ran and its length, fingerprinted (decision issue 372,
   * item 4): runs with the same workload and different settings are a
   * controlled comparison. Added in 7.6; older runs have none. Kept, like
   * `assertions`, on the MAX_DETAILED_ATTEMPTS most recent runs.
   */
  workload: z.string().regex(/^[0-9a-f]{8}$/).optional(),
  completedAt: z.string().datetime(),
});

/** Most recent verifications kept per expedition; the latest MAX_DETAILED_ATTEMPTS keep per-test detail. */
export const MAX_EXPEDITION_RUNS = 30;

/**
 * A graded verification of one expedition stage (ADR 0005 §9, #180). It runs
 * that stage's tests and every earlier stage's. Never the learner's files:
 * those stay in the expedition's local draft.
 */
export const ExpeditionRunSchema = z.object({
  id: AttemptIdSchema.optional(),
  stageId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
  /** The content version (fingerprint) the run was graded against. */
  version: z.string().regex(/^[0-9a-f]{64}$/),
  passed: z.boolean(),
  verdict: z.string().min(1),
  completedAt: z.string().datetime(),
  /** Outcome by test ID, as the runner reported it. */
  tests: z.record(z.string(), TestOutcomeSchema).optional(),
});

export const ExpeditionProgressSchema = z.object({
  runs: z
    .array(ExpeditionRunSchema)
    .transform((runs) => keepRecentDetail(runs.slice(-MAX_EXPEDITION_RUNS), "tests")),
});

export const LessonProgressSchema = z.object({
  lessonCompletedAt: z.string().datetime().optional(),
  simulationCompletedAt: z.string().datetime().optional(),
  quizAttempts: z
    .array(QuizAttemptSchema)
    .default([])
    .transform((attempts) => keepRecentDetail(attempts, "answers")),
  // Added after version 1 shipped; the default keeps older saves loading.
  challengeAttempts: z
    .array(ChallengeAttemptSchema)
    .default([])
    .transform((attempts) => keepRecentDetail(attempts, "tests")),
  // Added in Phase 4.3. Optional (read as "no runs") so saves and fixtures
  // from before it stay valid unchanged.
  // Over-long lists are trimmed, not rejected: a failed parse resets all progress.
  labRuns: z
    .array(LabRunSchema)
    .transform((runs) => keepRecentDetail(runs.slice(-MAX_LAB_RUNS), "assertions", "workload"))
    .optional(),
});

export const ProgressSchema = z.object({
  version: z.literal(1),
  lessons: z.record(
    z.string(),
    LessonProgressSchema
  ),
  // Added in Phase 6.7, by expedition slug. Optional, so earlier saves load unchanged.
  expeditions: z.record(z.string(), ExpeditionProgressSchema).optional(),
});

export type QuizAttempt = z.infer<typeof QuizAttemptSchema>;
export type ChallengeAttempt = z.infer<typeof ChallengeAttemptSchema>;
export type LabRun = z.infer<typeof LabRunSchema>;
export type ExpeditionRun = z.infer<typeof ExpeditionRunSchema>;
export type ExpeditionProgress = z.infer<typeof ExpeditionProgressSchema>;
export type LessonProgress = z.infer<typeof LessonProgressSchema>;
export type Progress = z.infer<typeof ProgressSchema>;

export const EMPTY_PROGRESS: Progress = {
  version: 1,
  lessons: {},
};

export function getBestScore(
  progress: LessonProgress | undefined
): number | null {
  const attempts = progress?.quizAttempts ?? [];

  if (attempts.length === 0) return null;

  return Math.max(...attempts.map((attempt) => attempt.score));
}

export function getBestChallengeScore(
  progress: LessonProgress | undefined
): number | null {
  const attempts = progress?.challengeAttempts ?? [];

  if (attempts.length === 0) return null;

  return Math.max(...attempts.map((attempt) => attempt.score));
}

export type ModuleActivities = {
  hasSimulation: boolean;
  hasQuiz: boolean;
  hasChallenge?: boolean;
};


export type LessonCompletion = {
  lessonComplete: boolean;
  simulationComplete: boolean;
  quizPassed: boolean;
  challengePassed: boolean;
  completed: number;
  total: number;
  percentage: number;
};

export function getLessonCompletion(
  progress: LessonProgress | undefined,
  activities: ModuleActivities
): LessonCompletion {
  const lessonComplete = Boolean(progress?.lessonCompletedAt);
  const simulationComplete = Boolean(progress?.simulationCompletedAt);
  const quizPassed = Boolean(
    progress?.quizAttempts.some((attempt) => attempt.passed)
  );
  const challengePassed = Boolean(
    progress?.challengeAttempts?.some((attempt) => attempt.passed)
  );

  const milestones = [
    lessonComplete,
    ...(activities.hasSimulation ? [simulationComplete] : []),
    ...(activities.hasQuiz ? [quizPassed] : []),
    ...(activities.hasChallenge ? [challengePassed] : []),
  ];

  const completed = milestones.filter(Boolean).length;

  return {
    lessonComplete,
    simulationComplete,
    quizPassed,
    challengePassed,
    completed,
    total: milestones.length,
    percentage: Math.round((completed / milestones.length) * 100),
  };
}
