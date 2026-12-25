import type { LearningModule } from "../module-types";
import { yesterdaysCoordinatesLesson } from "../lessons/yesterdays-coordinates";
import { yesterdaysCoordinatesSimulation } from "../simulations/yesterdays-coordinates";
import { yesterdaysCoordinatesQuiz } from "../quizzes/yesterdays-coordinates";
import { yesterdaysCoordinatesChallenge } from "../challenges/yesterdays-coordinates";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: yesterdaysCoordinatesLesson,
  simulation: yesterdaysCoordinatesSimulation,
  quiz: yesterdaysCoordinatesQuiz,
  challenge: yesterdaysCoordinatesChallenge,
};

export default learningModule;
