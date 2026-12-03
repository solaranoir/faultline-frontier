
import { z } from "zod";

export const QuizAttemptSchema = z.object({
  score: z.number().min(0).max(100),
  passed: z.boolean(),
  completedAt: z.string().datetime(),
});

export const LessonProgressSchema = z.object({
  lessonCompletedAt: z.string().datetime().optional(),
  simulationCompletedAt: z.string().datetime().optional(),
  quizAttempts: z.array(QuizAttemptSchema).default([]),
});

export const ProgressSchema = z.object({
  version: z.literal(1),
  lessons: z.record(
    z.string(),
    LessonProgressSchema
  ),
});

export type QuizAttempt = z.infer<typeof QuizAttemptSchema>;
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


export type LessonCompletion = {
  lessonComplete: boolean;
  simulationComplete: boolean;
  quizPassed: boolean;
  completed: number;
  total: number;
  percentage: number;
};

export function getLessonCompletion(
  progress: LessonProgress | undefined,
  activities: { hasSimulation: boolean; hasQuiz: boolean }
): LessonCompletion {
  const lessonComplete = Boolean(progress?.lessonCompletedAt);
  const simulationComplete = Boolean(progress?.simulationCompletedAt);
  const quizPassed = Boolean(
    progress?.quizAttempts.some((attempt) => attempt.passed)
  );

  const milestones = [
    lessonComplete,
    ...(activities.hasSimulation ? [simulationComplete] : []),
    ...(activities.hasQuiz ? [quizPassed] : []),
  ];

  const completed = milestones.filter(Boolean).length;

  return {
    lessonComplete,
    simulationComplete,
    quizPassed,
    completed,
    total: milestones.length,
    percentage: Math.round((completed / milestones.length) * 100),
  };
}
