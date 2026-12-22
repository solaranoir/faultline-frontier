import type { LearningModule } from "../module-types";
import { faultInjectionLesson } from "../lessons/fault-injection";
import { faultInjectionSimulation } from "../simulations/fault-injection";
import { faultInjectionQuiz } from "../quizzes/fault-injection";
import { faultInjectionChallenge } from "../challenges/fault-injection";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: faultInjectionLesson,
  simulation: faultInjectionSimulation,
  quiz: faultInjectionQuiz,
  challenge: faultInjectionChallenge,
};

export default learningModule;
