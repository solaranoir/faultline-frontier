import { Navigate, useParams } from "react-router-dom";

import { getLearningModule, getLessonPath } from "../../content/registry";
import { NotFoundPage } from "./NotFoundPage";

/**
 * Any other path under a real lesson (an unknown activity) opens that lesson's
 * Field Manual (#86); under an unknown lesson it is not found.
 */
export function UnknownActivityPage() {
  const { slug } = useParams<{ slug: string }>();
  const module = slug ? getLearningModule(slug) : undefined;
  return module ? <Navigate to={getLessonPath(module.lesson.slug)} replace /> : <NotFoundPage />;
}
