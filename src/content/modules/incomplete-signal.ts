import type { LearningModule } from "../module-types";
import { incompleteSignalLesson } from "../lessons/incomplete-signal";
import { incompleteSignalSimulation } from "../simulations/incomplete-signal";
import { incompleteSignalQuiz } from "../quizzes/incomplete-signal";
import { reportWhatsMissingChallenge } from "../challenges/report-whats-missing";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: incompleteSignalLesson,
  simulation: incompleteSignalSimulation,
  quiz: incompleteSignalQuiz,
  challenge: reportWhatsMissingChallenge,
};

export default learningModule;
