import { Link, useParams } from "react-router-dom";

import { getLab } from "../../content/labs";
import { getLearningModule, getLessonPath } from "../../content/registry";
import { LabPlayer } from "../labs/LabPlayer";
import { NextStep } from "./NextStep";
import { NotFoundPage } from "./NotFoundPage";

export function LabPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const lab = slug ? getLab(slug) : undefined;

  if (!module || !lab) {
    return <NotFoundPage />;
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-10">
      <Link to={getLessonPath(module.lesson.slug)} className="text-caption text-ff-accent underline">
        Back to lesson
      </Link>

      <LabPlayer key={lab.id} lab={lab} />

      <NextStep module={module} after="lab" />
    </main>
  );
}
