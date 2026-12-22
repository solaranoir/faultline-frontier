import type { LearningModule } from "../module-types";
import { replaySafeConsumersLesson } from "../lessons/replay-safe-consumers";
import { replaySafeConsumersSimulation } from "../simulations/replay-safe-consumers";
import { replaySafeConsumersQuiz } from "../quizzes/replay-safe-consumers";
import { replaySafeConsumersChallenge } from "../challenges/replay-safe-consumers";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: replaySafeConsumersLesson,
  simulation: replaySafeConsumersSimulation,
  quiz: replaySafeConsumersQuiz,
  challenge: replaySafeConsumersChallenge,
};

export default learningModule;
