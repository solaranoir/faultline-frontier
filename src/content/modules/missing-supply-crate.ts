import type { LearningModule } from "../module-types";
import { missingSupplyCrateLesson } from "../lessons/missing-supply-crate";
import { missingSupplyCrateSimulation } from "../simulations/missing-supply-crate";
import { missingSupplyCrateQuiz } from "../quizzes/missing-supply-crate";
import { missingSupplyCrateChallenge } from "../challenges/missing-supply-crate";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: missingSupplyCrateLesson,
  simulation: missingSupplyCrateSimulation,
  quiz: missingSupplyCrateQuiz,
  challenge: missingSupplyCrateChallenge,
};

export default learningModule;
