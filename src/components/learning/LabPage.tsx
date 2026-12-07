import { useCallback } from "react";
import { useParams } from "react-router-dom";

import { getLab } from "../../content/labs";
import { getLearningModule, getLessonPath } from "../../content/registry";
import { useProgress } from "../../progress/ProgressProvider";
import { LabPlayer, type FinishedLabRun } from "../labs/LabPlayer";
import { NextStep } from "./NextStep";
import { NotFoundPage } from "./NotFoundPage";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";
import { PageMain } from "../ui/layout";
import { Breadcrumb } from "../ui/Breadcrumb";

export function LabPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const lab = slug ? getLab(slug) : undefined;
  const { recordLabRun } = useProgress();

  const saveRun = useCallback(
    ({ record, controls, goals }: FinishedLabRun) => {
      if (!module || !lab || record.status === "ready" || record.status === "in-progress") return;
      recordLabRun(module.lesson.slug, {
        labId: lab.id,
        model: record.model,
        seed: record.seed,
        controls,
        status: record.status,
        goals,
        traceHash: record.traceHash,
        completedAt: new Date().toISOString(),
      });
    },
    [module, lab, recordLabRun]
  );

  useDocumentTitle(module && lab ? `Fault Injection Lab: ${module.lesson.title}` : NOT_FOUND_TITLE);

  if (!module || !lab) {
    return <NotFoundPage />;
  }

  return (
    <PageMain width="wide" className="space-y-6">
      <Breadcrumb
        items={[
          { label: "Trail", to: "/" },
          { label: module.lesson.title, to: getLessonPath(module.lesson.slug) },
          { label: "Fault Injection Lab" },
        ]}
      />

      <LabPlayer key={lab.id} lab={lab} onRunFinished={saveRun} />

      <NextStep module={module} after="lab" />
    </PageMain>
  );
}
