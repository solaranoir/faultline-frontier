import type { LearningModule } from "../module-types";
import { whatHappenedLesson } from "../lessons/what-happened-vs-known";
import { whatHappenedSimulation } from "../simulations/what-happened-vs-known";
import { whatHappenedQuiz } from "../quizzes/what-happened-vs-known";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: whatHappenedLesson,
  simulation: whatHappenedSimulation,
  quiz: whatHappenedQuiz,
};

export default learningModule;
