import type { LearningModule } from "../module-types";
import { yesterdaysWeatherLesson } from "../lessons/yesterdays-weather";
import { yesterdaysWeatherSimulation } from "../simulations/yesterdays-weather";
import { yesterdaysWeatherQuiz } from "../quizzes/yesterdays-weather";
import { yesterdaysWeatherChallenge } from "../challenges/yesterdays-weather";

/** One learning module, loaded on demand (#405); the trail order is in registry.ts. */
const learningModule: LearningModule = {
  lesson: yesterdaysWeatherLesson,
  simulation: yesterdaysWeatherSimulation,
  quiz: yesterdaysWeatherQuiz,
  challenge: yesterdaysWeatherChallenge,
};

export default learningModule;
