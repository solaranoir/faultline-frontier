
import { Route, Routes } from "react-router-dom";

import { LessonPage } from "./LessonPage";
import { SimulationPage } from "./SimulationPage";
import { QuizPage } from "./QuizPage";
import { ChallengePage } from "./ChallengePage";
import { NotFoundPage } from "./NotFoundPage";
import { LessonCatalogPage } from "./LessonCatalogPage";
import { ReferencePage } from "./ReferencePage";
import { LabPage } from "./LabPage";
import { BountyBoardPage } from "../bounties/BountyBoardPage";
import { MarshalsLogPage } from "../log/MarshalsLogPage";

export function LearningRoutes() {
  return (
    <Routes>
      <Route
        path="/"
        element={<LessonCatalogPage />}
      />

      <Route path="/reference" element={<ReferencePage />} />

      <Route path="/bounties" element={<BountyBoardPage />} />
      <Route path="/log" element={<MarshalsLogPage />} />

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
    </Routes>
  );
}

