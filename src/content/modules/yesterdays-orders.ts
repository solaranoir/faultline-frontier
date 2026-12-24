import type { LearningModule } from "../module-types";
import { yesterdaysOrdersLesson } from "../lessons/yesterdays-orders";
import { yesterdaysOrdersSimulation } from "../simulations/yesterdays-orders";
import { yesterdaysOrdersQuiz } from "../quizzes/yesterdays-orders";
import { yesterdaysOrdersChallenge } from "../challenges/yesterdays-orders";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: yesterdaysOrdersLesson,
  simulation: yesterdaysOrdersSimulation,
  quiz: yesterdaysOrdersQuiz,
  challenge: yesterdaysOrdersChallenge,
};

export default learningModule;
