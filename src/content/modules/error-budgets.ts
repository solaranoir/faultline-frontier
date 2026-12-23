import type { LearningModule } from "../module-types";
import { errorBudgetsLesson } from "../lessons/error-budgets";
import { errorBudgetsSimulation } from "../simulations/error-budgets";
import { errorBudgetsQuiz } from "../quizzes/error-budgets";
import { errorBudgetsChallenge } from "../challenges/error-budgets";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: errorBudgetsLesson,
  simulation: errorBudgetsSimulation,
  quiz: errorBudgetsQuiz,
  challenge: errorBudgetsChallenge,
};

export default learningModule;
