import type { LearningModule } from "../module-types";
import { crowdedClaimLesson } from "../lessons/crowded-claim";
import { crowdedClaimSimulation } from "../simulations/crowded-claim";
import { crowdedClaimQuiz } from "../quizzes/crowded-claim";
import { splitTheClaimChallenge } from "../challenges/split-the-claim";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: crowdedClaimLesson,
  simulation: crowdedClaimSimulation,
  quiz: crowdedClaimQuiz,
  challenge: splitTheClaimChallenge,
};

export default learningModule;
