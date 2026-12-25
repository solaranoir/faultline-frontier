import type { LearningModule } from "../module-types";
import { rebuildingTheBridgeLesson } from "../lessons/rebuilding-the-bridge";
import { rebuildingTheBridgeSimulation } from "../simulations/rebuilding-the-bridge";
import { rebuildingTheBridgeQuiz } from "../quizzes/rebuilding-the-bridge";
import { crossTheBridgeChallenge } from "../challenges/cross-the-bridge";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: rebuildingTheBridgeLesson,
  simulation: rebuildingTheBridgeSimulation,
  quiz: rebuildingTheBridgeQuiz,
  challenge: crossTheBridgeChallenge,
};

export default learningModule;
