import type { LearningModule } from "../module-types";
import { distributedTracingLesson } from "../lessons/distributed-tracing";
import { distributedTracingSimulation } from "../simulations/distributed-tracing";
import { distributedTracingQuiz } from "../quizzes/distributed-tracing";
import { distributedTracingChallenge } from "../challenges/distributed-tracing";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: distributedTracingLesson,
  simulation: distributedTracingSimulation,
  quiz: distributedTracingQuiz,
  challenge: distributedTracingChallenge,
};

export default learningModule;
