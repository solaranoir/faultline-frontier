import type { LearningModule } from "../module-types";
import { cancellationAndRollbackLesson } from "../lessons/cancellation-and-rollback";
import { cancellationAndRollbackSimulation } from "../simulations/cancellation-and-rollback";
import { cancellationAndRollbackQuiz } from "../quizzes/cancellation-and-rollback";
import { cancellationAndRollbackChallenge } from "../challenges/cancellation-and-rollback";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: cancellationAndRollbackLesson,
  simulation: cancellationAndRollbackSimulation,
  quiz: cancellationAndRollbackQuiz,
  challenge: cancellationAndRollbackChallenge,
};

export default learningModule;
