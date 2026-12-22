import type { LearningModule } from "../module-types";
import { recoveryStampedeLesson } from "../lessons/recovery-stampede";
import { recoveryStampedeSimulation } from "../simulations/recovery-stampede";
import { recoveryStampedeQuiz } from "../quizzes/recovery-stampede";
import { halfOpenStampedeChallenge } from "../challenges/half-open-stampede";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: recoveryStampedeLesson,
  simulation: recoveryStampedeSimulation,
  quiz: recoveryStampedeQuiz,
  challenge: halfOpenStampedeChallenge,
};

export default learningModule;
