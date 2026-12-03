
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

