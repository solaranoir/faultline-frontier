import { useCallback } from "react";
import { Navigate, useParams } from "react-router-dom";

import { getLab } from "../../content/labs";
import { workloadHash } from "../../engine/records/workload";
import { getLearningModule, getLessonPath } from "../../content/registry";
import { useProgress } from "../../progress/ProgressProvider";
import { labModes } from "../labs/lab-modes";
import { LabWorkspace, type FinishedLabRun } from "../labs/LabWorkspace";
import { NextStep } from "./NextStep";
import { NotFoundPage } from "./NotFoundPage";
import { MissionWorkspace } from "../workspace/MissionWorkspace";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";

export function LabPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const lab = slug ? getLab(slug) : undefined;
  const { recordLabRun } = useProgress();

  const saveRun = useCallback(
    ({ record, controls, goals, assertions }: FinishedLabRun) => {
      if (!module || !lab || record.status !== "completed" && record.status !== "budget-exhausted" && record.status !== "error") return;
      recordLabRun(module.lesson.slug, {
        labId: lab.id,
        model: record.model,
        seed: record.seed,
        controls,
        status: record.status,
        goals,
        ...(assertions ? { assertions } : {}),
        traceHash: record.traceHash,
        workload: workloadHash(record),
        completedAt: new Date().toISOString(),
      });
    },
    [module, lab, recordLabRun]
  );

  useDocumentTitle(module && lab ? `Fault Injection Lab: ${module.lesson.title}` : NOT_FOUND_TITLE);

  if (!module) {
    return <NotFoundPage />;
  }
  if (!lab) {
    // A lesson without a lab falls back to its Field Manual (#86).
    return <Navigate to={getLessonPath(module.lesson.slug)} replace />;
  }

  return (
    <MissionWorkspace
      module={module}
      active="lab"
      width="wide"
      breadcrumb={[
        { label: "Trail", to: "/" },
        { label: module.lesson.title, to: getLessonPath(module.lesson.slug) },
        { label: "Fault Injection Lab" },
      ]}
    >
      <LabWorkspace key={lab.id} lab={lab} modes={labModes(getLessonPath(module.lesson.slug), Boolean(module.simulation), lab)} onRunFinished={saveRun} />

      <NextStep module={module} after="lab" />
    </MissionWorkspace>
  );
}
