
import { z } from "zod";

export const QuizAttemptSchema = z.object({
  score: z.number().min(0).max(100),
  passed: z.boolean(),
  completedAt: z.string().datetime(),
});

/** A graded run of the module's coding challenge. Passed means "accepted". */
export const ChallengeAttemptSchema = z.object({
  score: z.number().int().min(0).max(100),
  passed: z.boolean(),
  verdict: z.string().min(1),
  completedAt: z.string().datetime(),
});

/** Most recent lab runs kept per lesson (ADR 0003 §8). */
export const MAX_LAB_RUNS = 20;

/**
 * A finished lab run. Lab status stays separate from lesson completion
 * (7.4); these records are evidence for the Bounty Board (ADR 0003 §1).
 */
export const LabRunSchema = z.object({
  labId: z.string().min(1),
  model: z.object({ id: z.string().min(1), version: z.number().int().positive() }),
  seed: z.number().int(),
  /** The settings in force when the run ended. */
  controls: z.record(z.string(), z.union([z.number(), z.string()])),
  status: z.enum(["completed", "budget-exhausted", "error"]),
  goals: z.record(z.string(), z.enum(["met", "not-met", "no-data", "not-evaluated"])),
  traceHash: z.string().regex(/^[0-9a-f]{8}$/),
  completedAt: z.string().datetime(),
});

export const LessonProgressSchema = z.object({
  lessonCompletedAt: z.string().datetime().optional(),
  simulationCompletedAt: z.string().datetime().optional(),
  quizAttempts: z.array(QuizAttemptSchema).default([]),
  // Added after version 1 shipped; the default keeps older saves loading.
  challengeAttempts: z.array(ChallengeAttemptSchema).default([]),
  // Added in Phase 4.3. Optional (read as "no runs") so saves and fixtures
  // from before it stay valid unchanged.
  // Over-long lists are trimmed, not rejected: a failed parse resets all progress.
  labRuns: z
    .array(LabRunSchema)
    .transform((runs) => runs.slice(-MAX_LAB_RUNS))
    .optional(),
});

export const ProgressSchema = z.object({
  version: z.literal(1),
  lessons: z.record(
    z.string(),
    LessonProgressSchema
  ),
});

export type QuizAttempt = z.infer<typeof QuizAttemptSchema>;
export type ChallengeAttempt = z.infer<typeof ChallengeAttemptSchema>;
export type LabRun = z.infer<typeof LabRunSchema>;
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
