import type { LearningModule } from "../module-types";
import { missingDispatchLesson } from "../lessons/missing-dispatch";
import { missingDispatchSimulation } from "../simulations/missing-dispatch";
import { missingDispatchQuiz } from "../quizzes/missing-dispatch";
import { missingDispatchChallenge } from "../challenges/missing-dispatch";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: missingDispatchLesson,
  simulation: missingDispatchSimulation,
  quiz: missingDispatchQuiz,
  challenge: missingDispatchChallenge,
};

export default learningModule;
