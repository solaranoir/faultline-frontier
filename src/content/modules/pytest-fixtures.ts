import type { LearningModule } from "../module-types";
import { pytestFixturesLesson } from "../lessons/pytest-fixtures";
import { pytestFixturesSimulation } from "../simulations/pytest-fixtures";
import { pytestFixturesQuiz } from "../quizzes/pytest-fixtures";
import { pytestFixturesChallenge } from "../challenges/pytest-fixtures";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: pytestFixturesLesson,
  simulation: pytestFixturesSimulation,
  quiz: pytestFixturesQuiz,
  challenge: pytestFixturesChallenge,
};

export default learningModule;
