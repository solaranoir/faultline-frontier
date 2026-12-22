import type { LearningModule } from "../module-types";
import { contextVarsLesson } from "../lessons/context-vars";
import { contextVarsSimulation } from "../simulations/context-vars";
import { contextVarsQuiz } from "../quizzes/context-vars";
import { contextVarsChallenge } from "../challenges/context-vars";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: contextVarsLesson,
  simulation: contextVarsSimulation,
  quiz: contextVarsQuiz,
  challenge: contextVarsChallenge,
};

export default learningModule;
