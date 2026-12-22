import type { LearningModule } from "../module-types";
import { testingAssumptionsLesson } from "../lessons/testing-assumptions";
import { testingAssumptionsSimulation } from "../simulations/testing-assumptions";
import { testingAssumptionsQuiz } from "../quizzes/testing-assumptions";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: testingAssumptionsLesson,
  simulation: testingAssumptionsSimulation,
  quiz: testingAssumptionsQuiz,
};

export default learningModule;
