import type { LearningModule } from "../module-types";
import { termsOfEntryLesson } from "../lessons/terms-of-entry";
import { termsOfEntrySimulation } from "../simulations/terms-of-entry";
import { termsOfEntryQuiz } from "../quizzes/terms-of-entry";
import { checkThePapersChallenge } from "../challenges/check-the-papers";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: termsOfEntryLesson,
  simulation: termsOfEntrySimulation,
  quiz: termsOfEntryQuiz,
  challenge: checkThePapersChallenge,
};

export default learningModule;
