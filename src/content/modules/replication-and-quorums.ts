import type { LearningModule } from "../module-types";
import { replicationAndQuorumsLesson } from "../lessons/replication-and-quorums";
import { replicationAndQuorumsSimulation } from "../simulations/replication-and-quorums";
import { replicationAndQuorumsQuiz } from "../quizzes/replication-and-quorums";
import { establishTheQuorumChallenge } from "../challenges/establish-the-quorum";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: replicationAndQuorumsLesson,
  simulation: replicationAndQuorumsSimulation,
  quiz: replicationAndQuorumsQuiz,
  challenge: establishTheQuorumChallenge,
};

export default learningModule;
