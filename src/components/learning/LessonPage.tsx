
import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { MissionDebrief } from "../continuity/MissionDebrief";
import { MissionNav } from "../continuity/MissionNav";
import { LessonViewer } from "../lessons/LessonViewer";
import {
  getLearningModule,
  getModuleActivities,
} from "../../content/registry";
import { useProgress } from "../../progress/ProgressProvider";
import { getLessonCompletion } from "../../progress/progress-schema";
import { buildLessonActivities } from "../lessons/lesson-activities";
import { NotFoundPage } from "./NotFoundPage";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";
import { resolvePresentation } from "../../content/presentation";
import { MissionWorkspace } from "../workspace/MissionWorkspace";

export function LessonPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const { getLessonProgress } = useProgress();

  useDocumentTitle(module ? module.lesson.title : NOT_FOUND_TITLE);
  const presentation = useMemo(
    () => (module ? resolvePresentation(module.lesson.slug, module.lesson.content) : undefined),
    [module]
  );

  if (!module) {
    return <NotFoundPage />;
  }

  const has = getModuleActivities(module);
  const completion = getLessonCompletion(
    getLessonProgress(module.lesson.slug),
    has
  );

  return (
    <MissionWorkspace
      module={module}
      active="manual"
      breadcrumb={[{ label: "Trail", to: "/" }, { label: module.lesson.title }]}
      index={presentation?.sections.map(({ id, title }) => ({ id, title }))}
    >
      <LessonViewer
        lesson={module.lesson}
        presentation={presentation}
        activities={buildLessonActivities(module, completion)}
        progress={<MissionDebrief module={module} />}
        footer={<MissionNav module={module} />}
      />
    </MissionWorkspace>
  );
}

