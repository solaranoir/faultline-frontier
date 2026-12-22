import type { LearningModule } from "../module-types";
import { gracefulDegradationLesson } from "../lessons/graceful-degradation";
import { gracefulDegradationSimulation } from "../simulations/graceful-degradation";
import { gracefulDegradationQuiz } from "../quizzes/graceful-degradation";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: gracefulDegradationLesson,
  simulation: gracefulDegradationSimulation,
  quiz: gracefulDegradationQuiz,
};

export default learningModule;
