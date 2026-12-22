import type { LearningModule } from "../module-types";
import { exceptionGroupsLesson } from "../lessons/exception-groups";
import { exceptionGroupsSimulation } from "../simulations/exception-groups";
import { exceptionGroupsQuiz } from "../quizzes/exception-groups";
import { exceptionGroupsChallenge } from "../challenges/exception-groups";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: exceptionGroupsLesson,
  simulation: exceptionGroupsSimulation,
  quiz: exceptionGroupsQuiz,
  challenge: exceptionGroupsChallenge,
};

export default learningModule;
