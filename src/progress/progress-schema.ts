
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

export const LessonProgressSchema = z.object({
  lessonCompletedAt: z.string().datetime().optional(),
  simulationCompletedAt: z.string().datetime().optional(),
  quizAttempts: z.array(QuizAttemptSchema).default([]),
  // Added after version 1 shipped; the default keeps older saves loading.
  challengeAttempts: z.array(ChallengeAttemptSchema).default([]),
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
