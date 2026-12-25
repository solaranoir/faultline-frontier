import type { LearningModule } from "../module-types";
import { sagasAndClockSkewLesson } from "../lessons/sagas-and-clock-skew";
import { sagasAndClockSkewSimulation } from "../simulations/sagas-and-clock-skew";
import { sagasAndClockSkewQuiz } from "../quizzes/sagas-and-clock-skew";
import { orderSagaChallenge } from "../challenges/order-saga";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: sagasAndClockSkewLesson,
  simulation: sagasAndClockSkewSimulation,
  quiz: sagasAndClockSkewQuiz,
  challenge: orderSagaChallenge,
};

export default learningModule;
