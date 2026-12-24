import type { LearningModule } from "../module-types";
import { missingDispatchesLesson } from "../lessons/missing-dispatches";
import { missingDispatchesSimulation } from "../simulations/missing-dispatches";
import { missingDispatchesQuiz } from "../quizzes/missing-dispatches";
import { repairTheDispatchesChallenge } from "../challenges/repair-the-dispatches";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: missingDispatchesLesson,
  simulation: missingDispatchesSimulation,
  quiz: missingDispatchesQuiz,
  challenge: repairTheDispatchesChallenge,
};

export default learningModule;
