import type { LearningModule } from "../module-types";
import { queueTracingLesson } from "../lessons/queue-tracing";
import { queueTracingSimulation } from "../simulations/queue-tracing";
import { queueTracingQuiz } from "../quizzes/queue-tracing";
import { queueTracingChallenge } from "../challenges/queue-tracing";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: queueTracingLesson,
  simulation: queueTracingSimulation,
  quiz: queueTracingQuiz,
  challenge: queueTracingChallenge,
};

export default learningModule;
