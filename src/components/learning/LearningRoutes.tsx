
import { Route, Routes } from "react-router-dom";

import { LessonPage } from "./LessonPage";
import { SimulationPage } from "./SimulationPage";
import { QuizPage } from "./QuizPage";
import { NotFoundPage } from "./NotFoundPage";
import { LessonCatalogPage } from "./LessonCatalogPage";

export function LearningRoutes() {
  return (
    <Routes>
      <Route
        path="/"
        element={<LessonCatalogPage />}
      />

      <Route
        path="/lessons/:slug"
        element={<LessonPage />}
      />

      <Route
        path="/lessons/:slug/simulation"
        element={<SimulationPage />}
      />

      <Route
        path="/lessons/:slug/quiz"
        element={<QuizPage />}
      />

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

