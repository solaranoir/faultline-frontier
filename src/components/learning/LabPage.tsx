import { useCallback } from "react";
import { Link, useParams } from "react-router-dom";

import { getLab } from "../../content/labs";
import { getLearningModule, getLessonPath } from "../../content/registry";
import { useProgress } from "../../progress/ProgressProvider";
import { LabPlayer, type FinishedLabRun } from "../labs/LabPlayer";
import { NextStep } from "./NextStep";
import { NotFoundPage } from "./NotFoundPage";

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

  if (!module || !lab) {
    return <NotFoundPage />;
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-10">
      <Link to={getLessonPath(module.lesson.slug)} className="text-sm text-teal-400 underline">
        Back to lesson
      </Link>

      <LabPlayer key={lab.id} lab={lab} onRunFinished={saveRun} />

      <NextStep module={module} after="lab" />
    </main>
  );
}
