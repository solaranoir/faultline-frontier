import type { LearningModule } from "../module-types";
import { clocksDisagreeLesson } from "../lessons/clocks-disagree";
import { clocksDisagreeSimulation } from "../simulations/clocks-disagree";
import { clocksDisagreeQuiz } from "../quizzes/clocks-disagree";
import { clocksDisagreeChallenge } from "../challenges/clocks-disagree";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: clocksDisagreeLesson,
  simulation: clocksDisagreeSimulation,
  quiz: clocksDisagreeQuiz,
  challenge: clocksDisagreeChallenge,
};

export default learningModule;
