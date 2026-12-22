import type { LearningModule } from "../module-types";
import { tailLatencyAndIsolationLesson } from "../lessons/tail-latency-and-isolation";
import { tailLatencyAndIsolationSimulation } from "../simulations/tail-latency-and-isolation";
import { tailLatencyAndIsolationQuiz } from "../quizzes/tail-latency-and-isolation";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: tailLatencyAndIsolationLesson,
  simulation: tailLatencyAndIsolationSimulation,
  quiz: tailLatencyAndIsolationQuiz,
};

export default learningModule;
