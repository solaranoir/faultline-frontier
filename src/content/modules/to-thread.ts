import type { LearningModule } from "../module-types";
import { toThreadLesson } from "../lessons/to-thread";
import { toThreadSimulation } from "../simulations/to-thread";
import { toThreadQuiz } from "../quizzes/to-thread";
import { toThreadChallenge } from "../challenges/to-thread";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: toThreadLesson,
  simulation: toThreadSimulation,
  quiz: toThreadQuiz,
  challenge: toThreadChallenge,
};

export default learningModule;
