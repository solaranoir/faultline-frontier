import type { LearningModule } from "../module-types";
import { controllingDownstreamWorkLesson } from "../lessons/controlling-downstream-work";
import { controllingDownstreamWorkSimulation } from "../simulations/controlling-downstream-work";
import { controllingDownstreamWorkQuiz } from "../quizzes/controlling-downstream-work";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: controllingDownstreamWorkLesson,
  simulation: controllingDownstreamWorkSimulation,
  quiz: controllingDownstreamWorkQuiz,
};

export default learningModule;
