
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { newAttemptId } from "./attempt-id";

import {
  type Progress,
  type LessonProgress,
  type QuizAttempt,
  type ChallengeAttempt,
  type LabRun,
  type ExpeditionRun,
  MAX_EXPEDITION_RUNS,
  MAX_LAB_RUNS,
  EMPTY_PROGRESS,
} from "./progress-schema";

import {
  PROGRESS_STORAGE_KEY,
  readProgress,
  saveProgress,
  type ProgressLoadStatus,
} from "./progress-storage";

type ProgressContextValue = {
  progress: Progress;
  /**
   * `unavailable` when the saved progress couldn't be read, so `progress`
   * may be missing work the learner did (#348). Views that count progress
   * show "Progress unavailable" then, not zero. Resetting progress, or
   * another tab saving readable progress, makes it `loaded` again.
   */
  loadStatus: ProgressLoadStatus;
  getLessonProgress: (slug: string) => LessonProgress | undefined;
  completeLesson: (slug: string) => void;
  completeSimulation: (slug: string) => void;
  recordQuizAttempt: (
    slug: string,
    attempt: QuizAttempt
  ) => void;
  recordChallengeAttempt: (
    slug: string,
    attempt: ChallengeAttempt
  ) => void;
  recordLabRun: (slug: string, run: LabRun) => void;
  /** A graded expedition stage verification (#180), by expedition slug. */
  recordExpeditionRun: (slug: string, run: ExpeditionRun) => void;
  /** Clears all progress in this browser (the Marshal's Log's delete, ADR 0004 §9). */
  resetProgress: () => void;
  /**
   * Applies a whole-progress update and saves it at once (sync, #170). The
   * update must be pure: it runs on the saved copy and again on React state.
   */
  mergeProgress: (update: (progress: Progress) => Progress) => Progress;
};

const ProgressContext =
  createContext<ProgressContextValue | null>(null);

export function ProgressProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [initial] = useState(readProgress);
  const [progress, setProgress] = useState<Progress>(initial.progress);
  const [loadStatus, setLoadStatus] = useState<ProgressLoadStatus>(initial.status);

  // Persistence is a side effect of committed state,
  // not part of a React state updater.
  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  const latest = useRef(progress);
  useEffect(() => {
    latest.current = progress;
  }, [progress]);

  // Another tab saved (sync, or learning there): adopt its copy.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== PROGRESS_STORAGE_KEY) return;
      const next = readProgress();
      setProgress(next.progress);
      setLoadStatus(next.status);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const updateProgress = useCallback(
    (
      slug: string,
      update: (current: LessonProgress) => LessonProgress
    ) => {
      setProgress((previous) => {
        const current = previous.lessons[slug] ?? {
          quizAttempts: [],
          challengeAttempts: [],
        };

        const next: Progress = {
          ...previous,
          lessons: {
            ...previous.lessons,
            [slug]: update(current),
          },
        };

        return next;
      });
    },
    []
  );

  const completeLesson = useCallback(
    (slug: string) => {
      updateProgress(slug, (current) => ({
        ...current,
        lessonCompletedAt:
          current.lessonCompletedAt ?? new Date().toISOString(),
      }));
    },
    [updateProgress]
  );

  const completeSimulation = useCallback(
    (slug: string) => {
      updateProgress(slug, (current) => ({
        ...current,
        simulationCompletedAt:
          current.simulationCompletedAt ??
          new Date().toISOString(),
      }));
    },
    [updateProgress]
  );

  const recordQuizAttempt = useCallback(
    (slug: string, attempt: QuizAttempt) => {
      updateProgress(slug, (current) => ({
        ...current,
        quizAttempts: [...current.quizAttempts, { id: newAttemptId(), ...attempt }],
      }));
    },
    [updateProgress]
  );

  const recordChallengeAttempt = useCallback(
    (slug: string, attempt: ChallengeAttempt) => {
      updateProgress(slug, (current) => ({
        ...current,
        challengeAttempts: [...(current.challengeAttempts ?? []), { id: newAttemptId(), ...attempt }],
      }));
    },
    [updateProgress]
  );

  const recordLabRun = useCallback(
    (slug: string, run: LabRun) => {
      updateProgress(slug, (current) => ({
        ...current,
        labRuns: [...(current.labRuns ?? []), { id: newAttemptId(), ...run }].slice(-MAX_LAB_RUNS),
      }));
    },
    [updateProgress]
  );

  const recordExpeditionRun = useCallback((slug: string, run: ExpeditionRun) => {
    setProgress((previous) => {
      const runs = previous.expeditions?.[slug]?.runs ?? [];
      return {
        ...previous,
        expeditions: {
          ...previous.expeditions,
          [slug]: { runs: [...runs, { id: newAttemptId(), ...run }].slice(-MAX_EXPEDITION_RUNS) },
        },
      };
    });
  }, []);

  const resetProgress = useCallback(() => {
    setProgress({ ...EMPTY_PROGRESS, lessons: {} });
    // Deliberately empty is known, not unknown.
    setLoadStatus("loaded");
  }, []);

  const mergeProgress = useCallback((update: (progress: Progress) => Progress) => {
    const next = update(latest.current);
    if (next !== latest.current) {
      latest.current = next;
      saveProgress(next);
      setProgress(update);
    }
    return next;
  }, []);

  const getLessonProgress = useCallback(
    (slug: string) => progress.lessons[slug],
    [progress]
  );

  const value = useMemo<ProgressContextValue>(
    () => ({
      progress,
      loadStatus,
      getLessonProgress,
      completeLesson,
      completeSimulation,
      recordQuizAttempt,
      recordChallengeAttempt,
      recordLabRun,
      recordExpeditionRun,
      resetProgress,
      mergeProgress,
    }),
    [
      progress,
      loadStatus,
      getLessonProgress,
      completeLesson,
      completeSimulation,
      recordQuizAttempt,
      recordChallengeAttempt,
      recordLabRun,
      recordExpeditionRun,
      resetProgress,
      mergeProgress,
    ]
  );

  return (
    <ProgressContext.Provider value={value}>
      {children}
    </ProgressContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useProgress(): ProgressContextValue {
  const context = useContext(ProgressContext);

  if (!context) {
    throw new Error(
      "useProgress must be used within a ProgressProvider"
    );
  }

  return context;
}
