import type { LearningModule } from "../module-types";
import { ghostsInTheRegistryLesson } from "../lessons/ghosts-in-the-registry";
import { ghostsInTheRegistrySimulation } from "../simulations/ghosts-in-the-registry";
import { ghostsInTheRegistryQuiz } from "../quizzes/ghosts-in-the-registry";
import { ghostsInTheRegistryChallenge } from "../challenges/ghosts-in-the-registry";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: ghostsInTheRegistryLesson,
  simulation: ghostsInTheRegistrySimulation,
  quiz: ghostsInTheRegistryQuiz,
  challenge: ghostsInTheRegistryChallenge,
};

export default learningModule;
