import type { LearningModule } from "../module-types";
import { optimisticConcurrencyLesson } from "../lessons/optimistic-concurrency";
import { optimisticConcurrencySimulation } from "../simulations/optimistic-concurrency";
import { optimisticConcurrencyQuiz } from "../quizzes/optimistic-concurrency";
import { optimisticConcurrencyChallenge } from "../challenges/optimistic-concurrency";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: optimisticConcurrencyLesson,
  simulation: optimisticConcurrencySimulation,
  quiz: optimisticConcurrencyQuiz,
  challenge: optimisticConcurrencyChallenge,
};

export default learningModule;
