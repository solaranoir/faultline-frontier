import { useParams } from "react-router-dom";

import { getLab } from "../../content/labs";
import { getLearningModule, getLessonPath } from "../../content/registry";
import { LabPlayer } from "../labs/LabPlayer";
import { NextStep } from "./NextStep";
import { NotFoundPage } from "./NotFoundPage";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";
import { PageMain } from "../ui/layout";
import { Breadcrumb } from "../ui/Breadcrumb";

export function LabPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const lab = slug ? getLab(slug) : undefined;

  useDocumentTitle(module && lab ? `Fault Injection Lab: ${module.lesson.title}` : NOT_FOUND_TITLE);

  if (!module || !lab) {
    return <NotFoundPage />;
  }

  return (
    <PageMain width="wide" className="space-y-6">
      <Breadcrumb
        items={[
          { label: "All lessons", to: "/" },
          { label: module.lesson.title, to: getLessonPath(module.lesson.slug) },
          { label: "Fault Injection Lab" },
        ]}
      />

      <LabPlayer key={lab.id} lab={lab} />

      <NextStep module={module} after="lab" />
    </PageMain>
  );
}
