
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
import { UnknownActivityPage } from "./UnknownActivityPage";
import { SiteLayout } from "../ui/SiteLayout";
import { BountyBoardPage } from "../bounties/BountyBoardPage";
import { MarshalsLogRoute, usePrefetchMarshalsLog } from "../log/MarshalsLogRoute";

// The workspace and expedition content load only on this route (ADR 0005 §10).
const ExpeditionPage = lazy(() => import("../expeditions/ExpeditionPage"));
// The atlas's graph and pages load only on atlas routes (7.5, routes approved in issue 348).
const AtlasPage = lazy(() => import("../atlas/AtlasPage"));
const TerritoryPage = lazy(() => import("../atlas/TerritoryPage"));
const FrontierDirectoryPage = lazy(() => import("../atlas/FrontierDirectoryPage"));
const NetworkPage = lazy(() => import("../atlas/NetworkPage"));
const RoutesPage = lazy(() => import("../atlas/RoutesPage"));
const RoutePage = lazy(() => import("../atlas/RoutePage"));

// The Field Passport loads only on passport routes (7.6, routes approved in issue 365).
const PassportLayout = lazy(() => import("../passport/PassportLayout"));
const passportPage = (name: "OverviewPage" | "StampsPage" | "CompetenciesPage" | "QualificationsPage" | "SealsPage" | "AwardsPage" | "PassportNotFound") =>
  lazy(() => import("../passport/PassportPages").then((pages) => ({ default: pages[name] })));
const PassportOverview = passportPage("OverviewPage");
const PassportStamps = passportPage("StampsPage");
const PassportCompetencies = passportPage("CompetenciesPage");
const PassportQualifications = passportPage("QualificationsPage");
const PassportSeals = passportPage("SealsPage");
const PassportAwards = passportPage("AwardsPage");
const PassportNotFound = passportPage("PassportNotFound");
// Archive, export and print (issue 119): each its own chunk, loaded when opened.
const PassportArchive = lazy(() => import("../passport/ArchivePage").then((module) => ({ default: module.ArchivePage })));
const PassportExports = lazy(() => import("../passport/ExportsPage").then((module) => ({ default: module.ExportsPage })));
const printPage = (name: "PrintPassportPage" | "PrintQualificationPage" | "PrintCardPage") =>
  lazy(() => import("../passport/PrintPages").then((pages) => ({ default: pages[name] })));
const PassportPrint = printPage("PrintPassportPage");
const PassportPrintQualification = printPage("PrintQualificationPage");
const PassportPrintCard = printPage("PrintCardPage");

function PassportLoading() {
  return (
    <p role="status" className="p-8 text-ff-muted">
      Loading the passport…
    </p>
  );
}

function AtlasLoading() {
  return (
    <p role="status" className="p-8 text-ff-muted">
      Loading the atlas…
    </p>
  );
}

export function LearningRoutes() {
  usePrefetchMarshalsLog();
  return (
    <Routes>
      {/* Every page, not-found included, renders under the site header. */}
      <Route element={<SiteLayout />}>
        <Route
          path="/"
          element={<LessonCatalogPage />}
        />

        <Route path="/reference" element={<ReferencePage />} />

        <Route path="/bounties" element={<BountyBoardPage />} />
        <Route path="/log" element={<MarshalsLogRoute />} />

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

        {/* An unknown activity falls back to the lesson's Field Manual (#86). */}
        <Route path="/lessons/:slug/*" element={<UnknownActivityPage />} />

        <Route
          path="/expeditions/:slug"
          element={
            <Suspense
              fallback={
                <p role="status" className="p-8 text-ff-muted">
                  Loading the expedition…
                </p>
              }
            >
              <ExpeditionPage />
            </Suspense>
          }
        />

        <Route
          path="/atlas"
          element={
            <Suspense fallback={<AtlasLoading />}>
              <AtlasPage />
            </Suspense>
          }
        />
        <Route
          path="/atlas/territories/:territoryId"
          element={
            <Suspense fallback={<AtlasLoading />}>
              <TerritoryPage />
            </Suspense>
          }
        />
        <Route
          path="/atlas/network"
          element={
            <Suspense fallback={<AtlasLoading />}>
              <NetworkPage />
            </Suspense>
          }
        />
        <Route
          path="/atlas/routes"
          element={
            <Suspense fallback={<AtlasLoading />}>
              <RoutesPage />
            </Suspense>
          }
        />
        <Route
          path="/atlas/routes/:routeId"
          element={
            <Suspense fallback={<AtlasLoading />}>
              <RoutePage />
            </Suspense>
          }
        />
        <Route
          path="/atlas/directory"
          element={
            <Suspense fallback={<AtlasLoading />}>
              <FrontierDirectoryPage />
            </Suspense>
          }
        />

        <Route
          path="/passport"
          element={
            <Suspense fallback={<PassportLoading />}>
              <PassportLayout />
            </Suspense>
          }
        >
          <Route index element={<PassportOverview />} />
          <Route path="territories" element={<PassportStamps />} />
          <Route path="competencies" element={<PassportCompetencies />} />
          <Route path="competencies/:id" element={<PassportCompetencies />} />
          <Route path="qualifications" element={<PassportQualifications />} />
          <Route path="qualifications/:id" element={<PassportQualifications />} />
          <Route path="seals" element={<PassportSeals />} />
          <Route path="awards" element={<PassportAwards />} />
          <Route path="evidence" element={<PassportArchive />} />
          <Route path="evidence/:id" element={<PassportArchive />} />
          <Route path="exports" element={<PassportExports />} />
          <Route path="print" element={<PassportPrint />} />
          <Route path="print/qualifications/:id" element={<PassportPrintQualification />} />
          <Route path="print/cards/:kind/:id" element={<PassportPrintCard />} />
          <Route path="*" element={<PassportNotFound />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

