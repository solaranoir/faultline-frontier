import type { LearningModule } from "../module-types";
import { cacheCreekLesson } from "../lessons/cache-creek";
import { cacheCreekSimulation } from "../simulations/cache-creek";
import { cacheCreekQuiz } from "../quizzes/cache-creek";
import { cacheCreekChallenge } from "../challenges/cache-creek";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: cacheCreekLesson,
  simulation: cacheCreekSimulation,
  quiz: cacheCreekQuiz,
  challenge: cacheCreekChallenge,
};

export default learningModule;
