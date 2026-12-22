import type { LearningModule } from "../module-types";
import { shipmentArrivedTwiceLesson } from "../lessons/shipment-arrived-twice";
import { shipmentArrivedTwiceSimulation } from "../simulations/shipment-arrived-twice";
import { shipmentArrivedTwiceQuiz } from "../quizzes/shipment-arrived-twice";
import { shipmentArrivedTwiceChallenge } from "../challenges/shipment-arrived-twice";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: shipmentArrivedTwiceLesson,
  simulation: shipmentArrivedTwiceSimulation,
  quiz: shipmentArrivedTwiceQuiz,
  challenge: shipmentArrivedTwiceChallenge,
};

export default learningModule;
