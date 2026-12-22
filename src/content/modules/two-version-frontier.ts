import type { LearningModule } from "../module-types";
import { twoVersionLesson } from "../lessons/two-version-frontier";
import { twoVersionSimulation } from "../simulations/two-version-frontier";
import { twoVersionQuiz } from "../quizzes/two-version-frontier";
import { twoVersionChallenge } from "../challenges/two-version-frontier";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: twoVersionLesson,
  simulation: twoVersionSimulation,
  quiz: twoVersionQuiz,
  challenge: twoVersionChallenge,
};

export default learningModule;
