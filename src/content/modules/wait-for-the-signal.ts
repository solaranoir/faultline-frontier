import type { LearningModule } from "../module-types";
import { waitForTheSignalLesson } from "../lessons/wait-for-the-signal";
import { waitForTheSignalSimulation } from "../simulations/wait-for-the-signal";
import { waitForTheSignalQuiz } from "../quizzes/wait-for-the-signal";
import { waitForTheSignalChallenge } from "../challenges/wait-for-the-signal";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: waitForTheSignalLesson,
  simulation: waitForTheSignalSimulation,
  quiz: waitForTheSignalQuiz,
  challenge: waitForTheSignalChallenge,
};

export default learningModule;
