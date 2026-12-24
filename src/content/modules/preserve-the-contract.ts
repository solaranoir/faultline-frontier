import type { LearningModule } from "../module-types";
import { preserveTheContractLesson } from "../lessons/preserve-the-contract";
import { preserveTheContractSimulation } from "../simulations/preserve-the-contract";
import { preserveTheContractQuiz } from "../quizzes/preserve-the-contract";
import { preserveTheContractChallenge } from "../challenges/preserve-the-contract";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: preserveTheContractLesson,
  simulation: preserveTheContractSimulation,
  quiz: preserveTheContractQuiz,
  challenge: preserveTheContractChallenge,
};

export default learningModule;
