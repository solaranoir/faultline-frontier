import type { LearningModule } from "../module-types";
import { isolationAndInvariantsLesson } from "../lessons/isolation-and-invariants";
import { isolationAndInvariantsSimulation } from "../simulations/isolation-and-invariants";
import { isolationAndInvariantsQuiz } from "../quizzes/isolation-and-invariants";
import { isolationAndInvariantsChallenge } from "../challenges/isolation-and-invariants";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: isolationAndInvariantsLesson,
  simulation: isolationAndInvariantsSimulation,
  quiz: isolationAndInvariantsQuiz,
  challenge: isolationAndInvariantsChallenge,
};

export default learningModule;
