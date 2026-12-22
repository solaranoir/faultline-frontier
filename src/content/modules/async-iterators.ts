import type { LearningModule } from "../module-types";
import { asyncIteratorsLesson } from "../lessons/async-iterators";
import { asyncIteratorsSimulation } from "../simulations/async-iterators";
import { asyncIteratorsQuiz } from "../quizzes/async-iterators";
import { asyncIteratorsChallenge } from "../challenges/async-iterators";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: asyncIteratorsLesson,
  simulation: asyncIteratorsSimulation,
  quiz: asyncIteratorsQuiz,
  challenge: asyncIteratorsChallenge,
};

export default learningModule;
