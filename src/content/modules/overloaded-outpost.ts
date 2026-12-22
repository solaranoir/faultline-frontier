import type { LearningModule } from "../module-types";
import { overloadedOutpostLesson } from "../lessons/overloaded-outpost";
import { overloadedOutpostSimulation } from "../simulations/overloaded-outpost";
import { overloadedOutpostQuiz } from "../quizzes/overloaded-outpost";
import { overloadedOutpostChallenge } from "../challenges/overloaded-outpost";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: overloadedOutpostLesson,
  simulation: overloadedOutpostSimulation,
  quiz: overloadedOutpostQuiz,
  challenge: overloadedOutpostChallenge,
};

export default learningModule;
