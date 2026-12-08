
import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { expeditionsForLesson, getExpeditionPath } from "../../content/expeditions/catalog";
import { LessonViewer } from "../lessons/LessonViewer";
import {
  getLearningModule,
  getLessonPath,
  getModuleActivities,
  getNextModule,
} from "../../content/registry";
import { useProgress } from "../../progress/ProgressProvider";
import { getLessonCompletion } from "../../progress/progress-schema";
import { buildLessonActivities } from "../lessons/lesson-activities";
import { NotFoundPage } from "./NotFoundPage";
import { LessonProgress } from "./LessonProgress";
import { Icon } from "../ui/Icon";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";
import { resolvePresentation } from "../../content/presentation";
import { MissionWorkspace } from "../workspace/MissionWorkspace";

export function LessonPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  const { getLessonProgress } = useProgress();

  useDocumentTitle(module ? module.lesson.title : NOT_FOUND_TITLE);
  const sections = useMemo(
    () => (module ? resolvePresentation(module.lesson.slug, module.lesson.content).sections : []),
    [module]
  );

  if (!module) {
    return <NotFoundPage />;
  }

  const next = getNextModule(module.lesson.slug);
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
      index={sections.map(({ id, title }) => ({ id, title }))}
    >
      <LessonViewer
        lesson={module.lesson}
        anchors={new Map(sections.map((section) => [section.blockIndex, section.id]))}
        activities={buildLessonActivities(module, completion)}
        progress={<LessonProgress slug={module.lesson.slug} {...has} />}
        footer={
          <nav aria-label="Lesson navigation" className="space-y-2">
            {expeditionsForLesson(module.lesson.slug).map((link) => (
              <p key={link.id}>
                <Link
                  to={getExpeditionPath(link)}
                  className="inline-flex min-h-11 items-center text-ff-accent hover:underline"
                >
                  Put this lesson to work: {link.title} (Frontier Expedition) →
                </Link>
              </p>
            ))}
            {next ? (
              <Link
                to={getLessonPath(next.lesson.slug)}
                className="text-ff-accent underline hover:decoration-2"
              >
                Next lesson: {next.lesson.title} <Icon name="arrow" />
              </Link>
            ) : (
              <Link to="/" className="text-ff-accent underline hover:decoration-2">
                Trail complete. Back to all lessons <Icon name="arrow" />
              </Link>
            )}
          </nav>
        }
      />
    </MissionWorkspace>
  );
}

