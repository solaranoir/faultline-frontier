import type { Lesson } from "../schemas/lesson";
import type { Simulation } from "../schemas/simulation";
import type { Quiz } from "../schemas/quiz";
import type { CodingChallenge } from "../schemas/coding-challenge";

/** A learning module with its full content: what the lesson and activity pages show. */
export type LearningModule = {
  lesson: Lesson;
  simulation?: Simulation;
  quiz?: Quiz;
  challenge?: CodingChallenge;
};

/**
 * A module as the catalog describes it (#405): everything navigation, the
 * trail, the Atlas, bounties, the passport, the log and progress need, and
 * none of the content they don't. Lesson blocks, simulation steps, quiz
 * options and answers, and challenge code load with the module's body.
 */
/** A lesson without its content blocks: what cards and navigation show. */
export type LessonSummary = Omit<Lesson, "content">;

export type CatalogModule = {
  lesson: LessonSummary;
  simulation?: Pick<Simulation, "id" | "title"> & { steps: readonly { id: string }[] };
  quiz?: Pick<Quiz, "id" | "title" | "passingScore"> & {
    questions: readonly { id: string; prompt: string }[];
  };
  challenge?: Pick<CodingChallenge, "id" | "title" | "difficulty" | "optional"> & {
    tests: readonly Pick<CodingChallenge["tests"][number], "id" | "testId" | "name" | "points" | "visibility">[];
  };
};

/** The catalog entry for a full module. The catalog test checks catalog.json against this. */
export function summarize(module: LearningModule): CatalogModule {
  const { lesson, simulation, quiz, challenge } = module;
  const { content, ...lessonSummary } = lesson;
  void content; // left out of the catalog
  return {
    lesson: lessonSummary,
    ...(simulation && {
      simulation: {
        id: simulation.id,
        title: simulation.title,
        steps: simulation.steps.map(({ id }) => ({ id })),
      },
    }),
    ...(quiz && {
      quiz: {
        id: quiz.id,
        title: quiz.title,
        passingScore: quiz.passingScore,
        questions: quiz.questions.map(({ id, prompt }) => ({ id, prompt })),
      },
    }),
    ...(challenge && {
      challenge: {
        id: challenge.id,
        title: challenge.title,
        difficulty: challenge.difficulty,
        optional: challenge.optional,
        tests: challenge.tests.map(({ id, testId, name, points, visibility }) => ({ id, testId, name, points, visibility })),
      },
    }),
  };
}

type AnyModule = {
  lesson: { slug: string };
  simulation?: unknown;
  quiz?: unknown;
  challenge?: { id: string; optional?: boolean };
};

export function getLessonPath(slug: string): string {
  return `/lessons/${encodeURIComponent(slug)}`;
}

/**
 * Which activities count toward a module's completion. An optional
 * challenge (the warm-ups) is still offered on the page, but not counted.
 */
export function getModuleActivities(module: AnyModule) {
  return {
    hasSimulation: Boolean(module.simulation),
    hasQuiz: Boolean(module.quiz),
    hasChallenge: Boolean(module.challenge && !module.challenge.optional),
  };
}

/** Lookups over one trail, shared by the full registry and the catalog. */
export function trailHelpers<M extends AnyModule>(path: readonly M[]) {
  const bySlug: Record<string, M> = Object.fromEntries(path.map((module) => [module.lesson.slug, module]));
  const getLearningModule = (slug: string): M | undefined =>
    Object.hasOwn(bySlug, slug) ? bySlug[slug] : undefined;
  const indexOf = (slug: string) => path.findIndex((module) => module.lesson.slug === slug);
  return {
    learningModules: bySlug,
    getLearningModule,
    getNextModule(slug: string): M | undefined {
      const index = indexOf(slug);
      return index === -1 ? undefined : path[index + 1];
    },
    /** The lesson before this one in trail order, or undefined for the first (#99). */
    getPreviousModule(slug: string): M | undefined {
      const index = indexOf(slug);
      return index > 0 ? path[index - 1] : undefined;
    },
    getChallenge(challengeId: string): NonNullable<M["challenge"]> | undefined {
      return path.find((module) => module.challenge?.id === challengeId)?.challenge as
        | NonNullable<M["challenge"]>
        | undefined;
    },
  };
}
