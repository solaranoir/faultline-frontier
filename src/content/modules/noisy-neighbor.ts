import type { LearningModule } from "../module-types";
import { noisyNeighborLesson } from "../lessons/noisy-neighbor";
import { noisyNeighborSimulation } from "../simulations/noisy-neighbor";
import { noisyNeighborQuiz } from "../quizzes/noisy-neighbor";
import { noisyNeighborChallenge } from "../challenges/noisy-neighbor";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: noisyNeighborLesson,
  simulation: noisyNeighborSimulation,
  quiz: noisyNeighborQuiz,
  challenge: noisyNeighborChallenge,
};

export default learningModule;
