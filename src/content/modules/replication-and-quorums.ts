import type { LearningModule } from "../module-types";
import { replicationAndQuorumsLesson } from "../lessons/replication-and-quorums";
import { replicationAndQuorumsSimulation } from "../simulations/replication-and-quorums";
import { replicationAndQuorumsQuiz } from "../quizzes/replication-and-quorums";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: replicationAndQuorumsLesson,
  simulation: replicationAndQuorumsSimulation,
  quiz: replicationAndQuorumsQuiz,
};

export default learningModule;
