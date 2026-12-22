import type { LearningModule } from "../module-types";
import { greenDashboardLesson } from "../lessons/green-dashboard";
import { greenDashboardSimulation } from "../simulations/green-dashboard";
import { greenDashboardQuiz } from "../quizzes/green-dashboard";
import { greenDashboardChallenge } from "../challenges/green-dashboard";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: greenDashboardLesson,
  simulation: greenDashboardSimulation,
  quiz: greenDashboardQuiz,
  challenge: greenDashboardChallenge,
};

export default learningModule;
