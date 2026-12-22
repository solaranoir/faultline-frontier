import type { ReactNode } from "react";

import type { LearningModule } from "../../content/module-types";
import { useModuleBody } from "./use-module-body";
import { Button } from "../ui/Button";

/**
 * Renders a page's activity once its module content has loaded. The mission
 * header and tabs come from the catalog and are already on screen; only this
 * part waits. A failed load (usually a dropped connection) offers a retry.
 */
export function ModuleBody({
  slug,
  children,
}: {
  slug: string;
  children: (module: LearningModule) => ReactNode;
}) {
  const { state, retry } = useModuleBody(slug);

  if (state.status === "ready") return <>{children(state.module)}</>;
  if (state.status === "loading") return <MissionLoading />;
  return <MissionLoadFailed onRetry={retry} />;
}

/** Shown while a page's content is on its way. */
export function MissionLoading() {
  return (
    <p role="status" className="py-8 text-ff-muted">
      Loading the mission…
    </p>
  );
}

/** Shown when a page's content failed to load, usually a dropped connection. */
export function MissionLoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="space-y-4 py-8">
      <p className="text-ff-text">
        This mission didn't load. Check your connection, then try again. Your
        progress is safe.
      </p>
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
