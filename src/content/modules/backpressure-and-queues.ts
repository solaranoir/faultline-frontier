import type { LearningModule } from "../module-types";
import { backpressureAndQueuesLesson } from "../lessons/backpressure-and-queues";
import { backpressureAndQueuesSimulation } from "../simulations/backpressure-and-queues";
import { backpressureAndQueuesQuiz } from "../quizzes/backpressure-and-queues";
import { backpressureAndQueuesChallenge } from "../challenges/backpressure-and-queues";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: backpressureAndQueuesLesson,
  simulation: backpressureAndQueuesSimulation,
  quiz: backpressureAndQueuesQuiz,
  challenge: backpressureAndQueuesChallenge,
};

export default learningModule;
