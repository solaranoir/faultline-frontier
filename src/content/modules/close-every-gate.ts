import type { LearningModule } from "../module-types";
import { closeEveryGateLesson } from "../lessons/close-every-gate";
import { closeEveryGateSimulation } from "../simulations/close-every-gate";
import { closeEveryGateQuiz } from "../quizzes/close-every-gate";
import { closeEveryGateChallenge } from "../challenges/close-every-gate";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: closeEveryGateLesson,
  simulation: closeEveryGateSimulation,
  quiz: closeEveryGateQuiz,
  challenge: closeEveryGateChallenge,
};

export default learningModule;
