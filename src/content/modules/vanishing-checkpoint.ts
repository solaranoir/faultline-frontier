import type { LearningModule } from "../module-types";
import { vanishingCheckpointLesson } from "../lessons/vanishing-checkpoint";
import { vanishingCheckpointSimulation } from "../simulations/vanishing-checkpoint";
import { vanishingCheckpointQuiz } from "../quizzes/vanishing-checkpoint";
import { vanishingCheckpointChallenge } from "../challenges/vanishing-checkpoint";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: vanishingCheckpointLesson,
  simulation: vanishingCheckpointSimulation,
  quiz: vanishingCheckpointQuiz,
  challenge: vanishingCheckpointChallenge,
};

export default learningModule;
