import type { LearningModule } from "../module-types";
import { dispatchManifestLesson } from "../lessons/dispatch-manifest";
import { dispatchManifestSimulation } from "../simulations/dispatch-manifest";
import { dispatchManifestQuiz } from "../quizzes/dispatch-manifest";
import { dispatchManifestChallenge } from "../challenges/dispatch-manifest";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: dispatchManifestLesson,
  simulation: dispatchManifestSimulation,
  quiz: dispatchManifestQuiz,
  challenge: dispatchManifestChallenge,
};

export default learningModule;
