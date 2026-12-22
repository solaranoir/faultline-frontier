import type { LearningModule } from "../module-types";
import { dataclassesAndValueObjectsLesson } from "../lessons/dataclasses-and-value-objects";
import { dataclassesAndValueObjectsSimulation } from "../simulations/dataclasses-and-value-objects";
import { dataclassesAndValueObjectsQuiz } from "../quizzes/dataclasses-and-value-objects";
import { dataclassesAndValueObjectsChallenge } from "../challenges/dataclasses-and-value-objects";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: dataclassesAndValueObjectsLesson,
  simulation: dataclassesAndValueObjectsSimulation,
  quiz: dataclassesAndValueObjectsQuiz,
  challenge: dataclassesAndValueObjectsChallenge,
};

export default learningModule;
