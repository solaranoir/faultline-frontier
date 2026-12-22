import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { MissionDebrief } from "../continuity/MissionDebrief";
import { MissionNav } from "../continuity/MissionNav";
import {
  getLearningModule,
  getModuleActivities,
  type CatalogModule,
} from "../../content/catalog";
import { useProgress } from "../../progress/ProgressProvider";
import { getLessonCompletion } from "../../progress/progress-schema";
import { buildLessonActivities } from "../lessons/lesson-activities";
import { useLessonManual } from "../lessons/use-lesson-manual";
import { NotFoundPage } from "./NotFoundPage";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";
import { MissionWorkspace } from "../workspace/MissionWorkspace";
import { MissionLoadFailed, MissionLoading } from "./ModuleBody";
import { useModuleBody } from "./use-module-body";

export function LessonPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;

  useDocumentTitle(module ? module.lesson.title : NOT_FOUND_TITLE);

  if (!module) {
    return <NotFoundPage />;
  }
  return <LessonWorkspace key={module.lesson.slug} module={module} />;
}

/**
 * The header and tabs come from the catalog and show at once. The Field
 * Manual waits for the lesson's content and the manual's own code (issue
 * 405), and its section index appears with it.
 */
function LessonWorkspace({ module }: { module: CatalogModule }) {
  const { getLessonProgress } = useProgress();
  const body = useModuleBody(module.lesson.slug);
  const { manual, failed: manualFailed, retry: retryManual } = useLessonManual();
  const full = body.state.status === "ready" ? body.state.module : undefined;
  const presentation = useMemo(
    () => (full && manual ? manual.resolvePresentation(full.lesson.slug, full.lesson.content) : undefined),
    [full, manual]
  );
  const completion = getLessonCompletion(
    getLessonProgress(module.lesson.slug),
    getModuleActivities(module)
  );

  let content;
  if (full && manual) {
    content = (
      <manual.LessonViewer
        lesson={full.lesson}
        presentation={presentation}
        activities={buildLessonActivities(module, completion)}
        progress={<MissionDebrief module={module} />}
        footer={<MissionNav module={module} />}
      />
    );
  } else if (body.state.status === "error" || manualFailed) {
    content = (
      <MissionLoadFailed
        onRetry={() => {
          if (body.state.status === "error") body.retry();
          if (manualFailed) retryManual();
        }}
      />
    );
  } else {
    content = <MissionLoading />;
  }

  return (
    <MissionWorkspace
      module={module}
      active="manual"
      breadcrumb={[{ label: "Trail", to: "/" }, { label: module.lesson.title }]}
      index={presentation?.sections.map(({ id, title }) => ({ id, title }))}
    >
      {content}
    </MissionWorkspace>
  );
}
