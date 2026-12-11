import { useParams } from "react-router-dom";

import { expeditionLinks } from "../../content/expeditions/catalog";
import { getExpedition } from "../../content/expeditions";
import { expeditionRunRecord, passedStages } from "../../progress/expedition-progress";
import { useProgress } from "../../progress/ProgressProvider";
import { useRunner } from "../../runner/RunnerProvider";
import { NotFoundPage } from "../learning/NotFoundPage";
import { ExpeditionWorkspace } from "./ExpeditionWorkspace";
import { Breadcrumb } from "../ui/Breadcrumb";
import { PageMain } from "../ui/layout";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";

/** /expeditions/:slug. Loaded lazily with the expedition content (ADR 0005 §10). */
export default function ExpeditionPage() {
  const { slug } = useParams<{ slug: string }>();
  const link = expeditionLinks.find((l) => l.slug === slug);
  const expedition = link ? getExpedition(link.id) : undefined;
  const runnerConfig = useRunner();
  const { progress, recordExpeditionRun } = useProgress();
  useDocumentTitle(expedition?.title ?? NOT_FOUND_TITLE);

  if (!link || !expedition) return <NotFoundPage />;

  return (
    <PageMain width="wide" className="space-y-6">
      <Breadcrumb items={[{ label: "Trail", to: "/" }, { label: expedition.title }]} />
      <ExpeditionWorkspace
        key={expedition.id}
        expedition={expedition}
        runnerConfig={runnerConfig}
        recordedPasses={passedStages(progress, link.slug, expedition.fingerprint)}
        onGraded={(run) => recordExpeditionRun(link.slug, expeditionRunRecord(run, expedition.fingerprint))}
      />
    </PageMain>
  );
}
