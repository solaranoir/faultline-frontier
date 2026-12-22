import type { LearningModule } from "../module-types";
import { badgeWithoutBloodlineLesson } from "../lessons/badge-without-bloodline";
import { badgeWithoutBloodlineSimulation } from "../simulations/badge-without-bloodline";
import { badgeWithoutBloodlineQuiz } from "../quizzes/badge-without-bloodline";
import { badgeWithoutBloodlineChallenge } from "../challenges/badge-without-bloodline";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: badgeWithoutBloodlineLesson,
  simulation: badgeWithoutBloodlineSimulation,
  quiz: badgeWithoutBloodlineQuiz,
  challenge: badgeWithoutBloodlineChallenge,
};

export default learningModule;
