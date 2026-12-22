import type { LearningModule } from "../module-types";
import { retriesAndShutdownLesson } from "../lessons/retries-and-shutdown";
import { retriesAndShutdownSimulation } from "../simulations/retries-and-shutdown";
import { retriesAndShutdownQuiz } from "../quizzes/retries-and-shutdown";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: retriesAndShutdownLesson,
  simulation: retriesAndShutdownSimulation,
  quiz: retriesAndShutdownQuiz,
};

export default learningModule;
