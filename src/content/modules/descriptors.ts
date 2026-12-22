import type { LearningModule } from "../module-types";
import { descriptorsLesson } from "../lessons/descriptors";
import { descriptorsSimulation } from "../simulations/descriptors";
import { descriptorsQuiz } from "../quizzes/descriptors";
import { descriptorsChallenge } from "../challenges/descriptors";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: descriptorsLesson,
  simulation: descriptorsSimulation,
  quiz: descriptorsQuiz,
  challenge: descriptorsChallenge,
};

export default learningModule;
