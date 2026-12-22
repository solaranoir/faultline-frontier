import type { LearningModule } from "../module-types";
import { concurrencyLimitsLesson } from "../lessons/concurrency-limits";
import { concurrencyLimitsSimulation } from "../simulations/concurrency-limits";
import { concurrencyLimitsQuiz } from "../quizzes/concurrency-limits";
import { concurrencyLimitsChallenge } from "../challenges/concurrency-limits";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: concurrencyLimitsLesson,
  simulation: concurrencyLimitsSimulation,
  quiz: concurrencyLimitsQuiz,
  challenge: concurrencyLimitsChallenge,
};

export default learningModule;
