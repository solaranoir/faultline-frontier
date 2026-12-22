import type { LearningModule } from "../module-types";
import { expiringClaimLesson } from "../lessons/expiring-claim";
import { expiringClaimSimulation } from "../simulations/expiring-claim";
import { expiringClaimQuiz } from "../quizzes/expiring-claim";
import { expiringClaimChallenge } from "../challenges/expiring-claim";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: expiringClaimLesson,
  simulation: expiringClaimSimulation,
  quiz: expiringClaimQuiz,
  challenge: expiringClaimChallenge,
};

export default learningModule;
