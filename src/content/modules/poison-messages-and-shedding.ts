import type { LearningModule } from "../module-types";
import { poisonMessagesAndSheddingLesson } from "../lessons/poison-messages-and-shedding";
import { poisonMessagesAndSheddingSimulation } from "../simulations/poison-messages-and-shedding";
import { poisonMessagesAndSheddingQuiz } from "../quizzes/poison-messages-and-shedding";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: poisonMessagesAndSheddingLesson,
  simulation: poisonMessagesAndSheddingSimulation,
  quiz: poisonMessagesAndSheddingQuiz,
};

export default learningModule;
