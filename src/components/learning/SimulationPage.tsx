
import { useParams } from "react-router-dom";
import { SimulationPlayer } from "../simulations/SimulationPlayer";
import {
  getLearningModule,
  getLessonPath,
} from "../../content/registry";
import { NotFoundPage } from "./NotFoundPage";
import { useProgress } from "../../progress/ProgressProvider";
import { NextStep } from "./NextStep";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";
import { PageMain } from "../ui/layout";
import { Breadcrumb } from "../ui/Breadcrumb";

export function SimulationPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const { completeSimulation } = useProgress();

  useDocumentTitle(module?.simulation ? `The Failure Range: ${module.lesson.title}` : NOT_FOUND_TITLE);

  if (!module?.simulation) {
    return <NotFoundPage />;
  }

  return (
    <PageMain width="reading" className="space-y-6">
      <Breadcrumb
        items={[
          { label: "All lessons", to: "/" },
          { label: module.lesson.title, to: getLessonPath(module.lesson.slug) },
          { label: "The Failure Range" },
        ]}
      />

      <SimulationPlayer
        key={module.simulation.id}
        simulation={module.simulation}
        onComplete={() => completeSimulation(module.lesson.slug)}
      />

      <NextStep module={module} after="simulation" />
    </PageMain>
  );
}

