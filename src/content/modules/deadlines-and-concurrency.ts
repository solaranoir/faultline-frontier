import type { LearningModule } from "../module-types";
import { deadlinesAndConcurrencyLesson } from "../lessons/deadlines-and-concurrency";
import { deadlinesAndConcurrencySimulation } from "../simulations/deadlines-and-concurrency";
import { deadlinesAndConcurrencyQuiz } from "../quizzes/deadlines-and-concurrency";
import { lastDispatchChallenge } from "../challenges/last-dispatch";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: deadlinesAndConcurrencyLesson,
  simulation: deadlinesAndConcurrencySimulation,
  quiz: deadlinesAndConcurrencyQuiz,
  challenge: lastDispatchChallenge,
};

export default learningModule;
