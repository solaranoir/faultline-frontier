import type { LearningModule } from "../module-types";
import { readAfterWriteConsistencyLesson } from "../lessons/read-after-write-consistency";
import { readAfterWriteConsistencySimulation } from "../simulations/read-after-write-consistency";
import { readAfterWriteConsistencyQuiz } from "../quizzes/read-after-write-consistency";
import { readAfterWriteChallenge } from "../challenges/read-after-write";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: readAfterWriteConsistencyLesson,
  simulation: readAfterWriteConsistencySimulation,
  quiz: readAfterWriteConsistencyQuiz,
  challenge: readAfterWriteChallenge,
};

export default learningModule;
