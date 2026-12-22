import type { LearningModule } from "../module-types";
import { duplicateWritesLesson } from "../lessons/duplicate-writes";
import { duplicateWritesSimulation } from "../simulations/duplicate-writes";
import { duplicateWritesQuiz } from "../quizzes/duplicate-writes";
import { warmupDedupeChallenge } from "../challenges/warmup-dedupe";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: duplicateWritesLesson,
  simulation: duplicateWritesSimulation,
  quiz: duplicateWritesQuiz,
  challenge: warmupDedupeChallenge,
};

export default learningModule;
