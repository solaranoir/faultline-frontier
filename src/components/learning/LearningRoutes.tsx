
import { lazy, Suspense } from "react";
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

// The Marshal's Log loads on first visit (ADR 0004 §8: kept out of the main bundle).
const MarshalsLogPage = lazy(() => import("../log/MarshalsLogPage").then((m) => ({ default: m.MarshalsLogPage })));

export function LearningRoutes() {
  return (
    <Routes>
      <Route
        path="/"
        element={<LessonCatalogPage />}
      />

      <Route path="/reference" element={<ReferencePage />} />

      <Route path="/bounties" element={<BountyBoardPage />} />
      <Route
        path="/log"
        element={
          <Suspense fallback={<p className="mx-auto max-w-4xl px-4 py-10">Opening the Marshal's Log…</p>}>
            <MarshalsLogPage />
          </Suspense>
        }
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

