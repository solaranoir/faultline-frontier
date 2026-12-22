import type { LearningModule } from "../module-types";
import { singleDispatchLesson } from "../lessons/single-dispatch";
import { singleDispatchSimulation } from "../simulations/single-dispatch";
import { singleDispatchQuiz } from "../quizzes/single-dispatch";
import { singleDispatchChallenge } from "../challenges/single-dispatch";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: singleDispatchLesson,
  simulation: singleDispatchSimulation,
  quiz: singleDispatchQuiz,
  challenge: singleDispatchChallenge,
};

export default learningModule;
