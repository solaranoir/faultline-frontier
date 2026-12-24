import type { LearningModule } from "../module-types";
import { lateDispatchLesson } from "../lessons/late-dispatch";
import { lateDispatchSimulation } from "../simulations/late-dispatch";
import { lateDispatchQuiz } from "../quizzes/late-dispatch";
import { missingUpdateChallenge } from "../challenges/missing-update";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: lateDispatchLesson,
  simulation: lateDispatchSimulation,
  quiz: lateDispatchQuiz,
  challenge: missingUpdateChallenge,
};

export default learningModule;
