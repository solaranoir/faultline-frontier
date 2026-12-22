import type { LearningModule } from "../module-types";
import { outboxAndReplaySafetyLesson } from "../lessons/outbox-and-replay-safety";
import { outboxAndReplaySafetySimulation } from "../simulations/outbox-and-replay-safety";
import { outboxAndReplaySafetyQuiz } from "../quizzes/outbox-and-replay-safety";
import { observationRelayChallenge } from "../challenges/observation-relay";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: outboxAndReplaySafetyLesson,
  simulation: outboxAndReplaySafetySimulation,
  quiz: outboxAndReplaySafetyQuiz,
  challenge: observationRelayChallenge,
};

export default learningModule;
