import { Navigate, useParams } from "react-router-dom";
import { SimulationPlayer } from "../simulations/SimulationPlayer";
import { getLearningModule, getLessonPath } from "../../content/catalog";
import { NotFoundPage } from "./NotFoundPage";
import { MissionWorkspace } from "../workspace/MissionWorkspace";
import { useProgress } from "../../progress/ProgressProvider";
import { NextStep } from "./NextStep";
import { ModuleBody } from "./ModuleBody";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";

export function SimulationPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const { completeSimulation } = useProgress();

  useDocumentTitle(
    module?.simulation
      ? `The Failure Range: ${module.lesson.title}`
      : NOT_FOUND_TITLE,
  );

  if (!module) {
    return <NotFoundPage />;
  }
  if (!module.simulation) {
    // A lesson without this activity falls back to its Field Manual (#86).
    return <Navigate to={getLessonPath(module.lesson.slug)} replace />;
  }

  return (
    <MissionWorkspace
      module={module}
      active="simulation"
      width="reading"
      breadcrumb={[
        { label: "Trail", to: "/" },
        { label: module.lesson.title, to: getLessonPath(module.lesson.slug) },
        { label: "The Failure Range" },
      ]}
    >
      <ModuleBody slug={module.lesson.slug}>
        {(loaded) =>
          loaded.simulation && (
            <>
              <SimulationPlayer
                key={loaded.simulation.id}
                simulation={loaded.simulation}
                onComplete={() => completeSimulation(module.lesson.slug)}
              />

              <NextStep module={module} after="simulation" />
            </>
          )
        }
      </ModuleBody>
    </MissionWorkspace>
  );
}
