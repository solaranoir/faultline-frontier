import type { LearningModule } from "../module-types";
import { fifthOutpostLesson } from "../lessons/fifth-outpost";
import { fifthOutpostSimulation } from "../simulations/fifth-outpost";
import { fifthOutpostQuiz } from "../quizzes/fifth-outpost";
import { placeTheKeysChallenge } from "../challenges/place-the-keys";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: fifthOutpostLesson,
  simulation: fifthOutpostSimulation,
  quiz: fifthOutpostQuiz,
  challenge: placeTheKeysChallenge,
};

export default learningModule;
