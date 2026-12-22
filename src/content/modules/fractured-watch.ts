import type { LearningModule } from "../module-types";
import { fracturedWatchLesson } from "../lessons/fractured-watch";
import { fracturedWatchSimulation } from "../simulations/fractured-watch";
import { fracturedWatchQuiz } from "../quizzes/fractured-watch";
import { fracturedWatchChallenge } from "../challenges/fractured-watch";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: fracturedWatchLesson,
  simulation: fracturedWatchSimulation,
  quiz: fracturedWatchQuiz,
  challenge: fracturedWatchChallenge,
};

export default learningModule;
