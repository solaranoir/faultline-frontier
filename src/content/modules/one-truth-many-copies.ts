import type { LearningModule } from "../module-types";
import { oneTruthManyCopiesLesson } from "../lessons/one-truth-many-copies";
import { oneTruthManyCopiesSimulation } from "../simulations/one-truth-many-copies";
import { oneTruthManyCopiesQuiz } from "../quizzes/one-truth-many-copies";
import { auditTheRegisterChallenge } from "../challenges/audit-the-register";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: oneTruthManyCopiesLesson,
  simulation: oneTruthManyCopiesSimulation,
  quiz: oneTruthManyCopiesQuiz,
  challenge: auditTheRegisterChallenge,
};

export default learningModule;
