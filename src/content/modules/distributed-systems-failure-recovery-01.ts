import type { LearningModule } from "../module-types";
import { failureRecoveryLesson } from "../lessons/failure-recovery";
import { failureRecoverySimulation } from "../simulations/failure-recovery";
import { failureRecoveryQuiz } from "../quizzes/failure-recovery";
import { recoveryCoordinatorChallenge } from "../challenges/recovery-coordinator";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: failureRecoveryLesson,
  simulation: failureRecoverySimulation,
  quiz: failureRecoveryQuiz,
  challenge: recoveryCoordinatorChallenge,
};

export default learningModule;
