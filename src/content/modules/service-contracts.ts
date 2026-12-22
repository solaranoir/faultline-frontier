import type { LearningModule } from "../module-types";
import { serviceContractsLesson } from "../lessons/service-contracts";
import { serviceContractsSimulation } from "../simulations/service-contracts";
import { serviceContractsQuiz } from "../quizzes/service-contracts";
import { serviceContractsChallenge } from "../challenges/service-contracts";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: serviceContractsLesson,
  simulation: serviceContractsSimulation,
  quiz: serviceContractsQuiz,
  challenge: serviceContractsChallenge,
};

export default learningModule;
