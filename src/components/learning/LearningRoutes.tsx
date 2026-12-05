
import { Route, Routes } from "react-router-dom";

import { LessonPage } from "./LessonPage";
import { SimulationPage } from "./SimulationPage";
import { QuizPage } from "./QuizPage";
import { ChallengePage } from "./ChallengePage";
import { NotFoundPage } from "./NotFoundPage";
import { LessonCatalogPage } from "./LessonCatalogPage";
import { ReferencePage } from "./ReferencePage";
import { LabPage } from "./LabPage";
import { SiteLayout } from "../ui/SiteLayout";

export function LearningRoutes() {
  return (
    <Routes>
      {/* Every page, not-found included, renders under the site header. */}
      <Route element={<SiteLayout />}>
        <Route
          path="/"
          element={<LessonCatalogPage />}
        />

        <Route path="/reference" element={<ReferencePage />} />

        <Route
          path="/lessons/:slug"
          element={<LessonPage />}
        />

        <Route
          path="/lessons/:slug/simulation"
          element={<SimulationPage />}
        />

        <Route
          path="/lessons/:slug/lab"
          element={<LabPage />}
        />

        <Route
          path="/lessons/:slug/quiz"
          element={<QuizPage />}
        />

        <Route
          path="/lessons/:slug/challenge"
          element={<ChallengePage />}
        />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

