
import { Link, useParams } from "react-router-dom";
import { SimulationPlayer } from "../simulations/SimulationPlayer";
import {
  getLearningModule,
  getLessonPath,
} from "../../content/registry";
import { NotFoundPage } from "./NotFoundPage";
import { useProgress } from "../../progress/ProgressProvider";
import { NextStep } from "./NextStep";

export function SimulationPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const { completeSimulation } = useProgress();

  if (!module?.simulation) {
    return <NotFoundPage />;
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <Link
        to={getLessonPath(module.lesson.slug)}
        className="text-caption text-ff-accent underline"
      >
        Back to lesson
      </Link>

      <SimulationPlayer
        key={module.simulation.id}
        simulation={module.simulation}
        onComplete={() => completeSimulation(module.lesson.slug)}
      />

      <NextStep module={module} after="simulation" />
    </main>
  );
}

