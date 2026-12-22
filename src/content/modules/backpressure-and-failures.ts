import type { LearningModule } from "../module-types";
import { backpressureAndFailuresLesson } from "../lessons/backpressure-and-failures";
import { backpressureAndFailuresSimulation } from "../simulations/backpressure-and-failures";
import { backpressureAndFailuresQuiz } from "../quizzes/backpressure-and-failures";
import { signalPipelineChallenge } from "../challenges/signal-pipeline";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: backpressureAndFailuresLesson,
  simulation: backpressureAndFailuresSimulation,
  quiz: backpressureAndFailuresQuiz,
  challenge: signalPipelineChallenge,
};

export default learningModule;
