import type { LearningModule } from "../module-types";
import { phantomCommitLesson } from "../lessons/phantom-commit";
import { phantomCommitSimulation } from "../simulations/phantom-commit";
import { phantomCommitQuiz } from "../quizzes/phantom-commit";
import { phantomCommitChallenge } from "../challenges/phantom-commit";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: phantomCommitLesson,
  simulation: phantomCommitSimulation,
  quiz: phantomCommitQuiz,
  challenge: phantomCommitChallenge,
};

export default learningModule;
