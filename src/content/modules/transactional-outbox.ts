import type { LearningModule } from "../module-types";
import { transactionalOutboxLesson } from "../lessons/transactional-outbox";
import { transactionalOutboxSimulation } from "../simulations/transactional-outbox";
import { transactionalOutboxQuiz } from "../quizzes/transactional-outbox";
import { transactionalOutboxChallenge } from "../challenges/transactional-outbox";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: transactionalOutboxLesson,
  simulation: transactionalOutboxSimulation,
  quiz: transactionalOutboxQuiz,
  challenge: transactionalOutboxChallenge,
};

export default learningModule;
