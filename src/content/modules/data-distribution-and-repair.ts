import type { LearningModule } from "../module-types";
import { dataDistributionAndRepairLesson } from "../lessons/data-distribution-and-repair";
import { dataDistributionAndRepairSimulation } from "../simulations/data-distribution-and-repair";
import { dataDistributionAndRepairQuiz } from "../quizzes/data-distribution-and-repair";
import { recoverTheReplicasChallenge } from "../challenges/recover-the-replicas";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: dataDistributionAndRepairLesson,
  simulation: dataDistributionAndRepairSimulation,
  quiz: dataDistributionAndRepairQuiz,
  challenge: recoverTheReplicasChallenge,
};

export default learningModule;
