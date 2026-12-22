import type { LearningModule } from "../module-types";
import { serviceBoundariesLesson } from "../lessons/service-boundaries";
import { serviceBoundariesSimulation } from "../simulations/service-boundaries";
import { serviceBoundariesQuiz } from "../quizzes/service-boundaries";
import { observationCorrectionsChallenge } from "../challenges/observation-corrections";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: serviceBoundariesLesson,
  simulation: serviceBoundariesSimulation,
  quiz: serviceBoundariesQuiz,
  challenge: observationCorrectionsChallenge,
};

export default learningModule;
