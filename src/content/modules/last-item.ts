import type { LearningModule } from "../module-types";
import { lastItemLesson } from "../lessons/last-item";
import { lastItemSimulation } from "../simulations/last-item";
import { lastItemQuiz } from "../quizzes/last-item";
import { lastItemChallenge } from "../challenges/last-item";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: lastItemLesson,
  simulation: lastItemSimulation,
  quiz: lastItemQuiz,
  challenge: lastItemChallenge,
};

export default learningModule;
