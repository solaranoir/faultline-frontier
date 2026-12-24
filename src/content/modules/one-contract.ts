import type { LearningModule } from "../module-types";
import { oneContractLesson } from "../lessons/one-contract";
import { oneContractSimulation } from "../simulations/one-contract";
import { oneContractQuiz } from "../quizzes/one-contract";
import { oneContractChallenge } from "../challenges/one-contract";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: oneContractLesson,
  simulation: oneContractSimulation,
  quiz: oneContractQuiz,
  challenge: oneContractChallenge,
};

export default learningModule;
