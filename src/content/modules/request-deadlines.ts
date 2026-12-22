import type { LearningModule } from "../module-types";
import { requestDeadlinesLesson } from "../lessons/request-deadlines";
import { requestDeadlinesSimulation } from "../simulations/request-deadlines";
import { requestDeadlinesQuiz } from "../quizzes/request-deadlines";
import { requestDeadlinesChallenge } from "../challenges/request-deadlines";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: requestDeadlinesLesson,
  simulation: requestDeadlinesSimulation,
  quiz: requestDeadlinesQuiz,
  challenge: requestDeadlinesChallenge,
};

export default learningModule;
