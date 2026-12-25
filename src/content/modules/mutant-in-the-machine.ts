import type { LearningModule } from "../module-types";
import { mutantInTheMachineLesson } from "../lessons/mutant-in-the-machine";
import { mutantInTheMachineSimulation } from "../simulations/mutant-in-the-machine";
import { mutantInTheMachineQuiz } from "../quizzes/mutant-in-the-machine";
import { killTheMutantsChallenge } from "../challenges/kill-the-mutants";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: mutantInTheMachineLesson,
  simulation: mutantInTheMachineSimulation,
  quiz: mutantInTheMachineQuiz,
  challenge: killTheMutantsChallenge,
};

export default learningModule;
