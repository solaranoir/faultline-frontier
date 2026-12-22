import type { LearningModule } from "../module-types";
import { circuitBreakerChallenge, circuitBreakerLesson } from "../lessons/circuit-breaker";
import { circuitBreakerSimulation } from "../simulations/circuit-breaker";
import { circuitBreakerQuiz } from "../quizzes/circuit-breaker";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: circuitBreakerLesson,
  simulation: circuitBreakerSimulation,
  quiz: circuitBreakerQuiz,
  challenge: circuitBreakerChallenge,
};

export default learningModule;
