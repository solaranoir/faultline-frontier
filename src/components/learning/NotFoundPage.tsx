import { Link } from "react-router-dom";

import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";
import { PageMain } from "../ui/layout";

export function NotFoundPage() {
  useDocumentTitle(NOT_FOUND_TITLE);

  return (
    <PageMain width="reading" className="space-y-4">
      <h1 className="font-display text-lesson-title font-bold text-ff-heading">
        Lost beyond the frontier
      </h1>

      <p className="text-body">
        This lesson or activity could not be found.
      </p>

      <Link
        to="/"
        className="text-ff-accent underline"
      >
        Return to the learning trail
      </Link>
    </PageMain>
  );
}
