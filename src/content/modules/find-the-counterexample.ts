import type { LearningModule } from "../module-types";
import { findTheCounterexampleLesson } from "../lessons/find-the-counterexample";
import { findTheCounterexampleSimulation } from "../simulations/find-the-counterexample";
import { findTheCounterexampleQuiz } from "../quizzes/find-the-counterexample";
import { findTheCounterexampleChallenge } from "../challenges/find-the-counterexample";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: findTheCounterexampleLesson,
  simulation: findTheCounterexampleSimulation,
  quiz: findTheCounterexampleQuiz,
  challenge: findTheCounterexampleChallenge,
};

export default learningModule;
