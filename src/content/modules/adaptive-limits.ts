import type { LearningModule } from "../module-types";
import { adaptiveLimitsLesson } from "../lessons/adaptive-limits";
import { adaptiveLimitsSimulation } from "../simulations/adaptive-limits";
import { adaptiveLimitsQuiz } from "../quizzes/adaptive-limits";
import { adaptiveClientChallenge } from "../challenges/adaptive-client";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: adaptiveLimitsLesson,
  simulation: adaptiveLimitsSimulation,
  quiz: adaptiveLimitsQuiz,
  challenge: adaptiveClientChallenge,
};

export default learningModule;
