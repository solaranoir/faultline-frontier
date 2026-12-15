import { DIRECTORY_PATH } from "../../atlas/destinations";
import { PageMain } from "../ui/layout";
import { TextLink } from "../ui/lists";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";

/** An atlas link to something that doesn't exist: say so, and offer the directory (issue 348). */
export function AtlasNotFound() {
  useDocumentTitle(NOT_FOUND_TITLE);
  return (
    <PageMain width="reading" className="space-y-4">
      <h1 className="font-display text-lesson-title font-bold text-ff-heading">Not on the map</h1>
      <p className="text-body">This territory isn't part of the Frontier. The link may be old or mistyped.</p>
      <p>
        <TextLink to={DIRECTORY_PATH}>Browse every destination in the Frontier Directory</TextLink>
      </p>
    </PageMain>
  );
}
