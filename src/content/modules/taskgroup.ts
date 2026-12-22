import type { LearningModule } from "../module-types";
import { taskGroupLesson } from "../lessons/taskgroup";
import { taskGroupSimulation } from "../simulations/taskgroup";
import { taskGroupQuiz } from "../quizzes/taskgroup";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: taskGroupLesson,
  simulation: taskGroupSimulation,
  quiz: taskGroupQuiz,
};

export default learningModule;
