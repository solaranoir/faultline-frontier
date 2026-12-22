import type { LearningModule } from "../module-types";
import { staleMarshalLesson } from "../lessons/stale-marshal";
import { staleMarshalSimulation } from "../simulations/stale-marshal";
import { staleMarshalQuiz } from "../quizzes/stale-marshal";
import { staleMarshalChallenge } from "../challenges/stale-marshal";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: staleMarshalLesson,
  simulation: staleMarshalSimulation,
  quiz: staleMarshalQuiz,
  challenge: staleMarshalChallenge,
};

export default learningModule;
