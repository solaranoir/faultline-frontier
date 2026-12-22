import type { LearningModule } from "../module-types";
import { snapshotSmugglerLesson } from "../lessons/snapshot-smuggler";
import { snapshotSmugglerSimulation } from "../simulations/snapshot-smuggler";
import { snapshotSmugglerQuiz } from "../quizzes/snapshot-smuggler";
import { snapshotSmugglerChallenge } from "../challenges/snapshot-smuggler";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: snapshotSmugglerLesson,
  simulation: snapshotSmugglerSimulation,
  quiz: snapshotSmugglerQuiz,
  challenge: snapshotSmugglerChallenge,
};

export default learningModule;
