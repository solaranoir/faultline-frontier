import type { LearningModule } from "../module-types";
import { outOfOrderLesson } from "../lessons/out-of-order";
import { outOfOrderSimulation } from "../simulations/out-of-order";
import { outOfOrderQuiz } from "../quizzes/out-of-order";
import { outOfOrderChallenge } from "../challenges/out-of-order";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: outOfOrderLesson,
  simulation: outOfOrderSimulation,
  quiz: outOfOrderQuiz,
  challenge: outOfOrderChallenge,
};

export default learningModule;
