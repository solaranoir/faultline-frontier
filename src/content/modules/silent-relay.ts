import type { LearningModule } from "../module-types";
import { silentRelayLesson } from "../lessons/silent-relay";
import { silentRelaySimulation } from "../simulations/silent-relay";
import { silentRelayQuiz } from "../quizzes/silent-relay";
import { silentRelayChallenge } from "../challenges/silent-relay";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: silentRelayLesson,
  simulation: silentRelaySimulation,
  quiz: silentRelayQuiz,
  challenge: silentRelayChallenge,
};

export default learningModule;
