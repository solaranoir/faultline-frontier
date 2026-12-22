import type { LearningModule } from "../module-types";
import { configuredCallablesAndErrorsLesson } from "../lessons/configured-callables-and-errors";
import { configuredCallablesAndErrorsSimulation } from "../simulations/configured-callables-and-errors";
import { configuredCallablesAndErrorsQuiz } from "../quizzes/configured-callables-and-errors";
import { configuredCallablesAndErrorsChallenge } from "../challenges/configured-callables-and-errors";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: configuredCallablesAndErrorsLesson,
  simulation: configuredCallablesAndErrorsSimulation,
  quiz: configuredCallablesAndErrorsQuiz,
  challenge: configuredCallablesAndErrorsChallenge,
};

export default learningModule;
