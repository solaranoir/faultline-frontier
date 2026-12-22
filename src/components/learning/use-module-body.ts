import { useEffect, useState } from "react";

import { loadModuleBody, peekModuleBody } from "../../content/bodies";
import type { LearningModule } from "../../content/module-types";

export type BodyState =
  | { status: "ready"; module: LearningModule }
  | { status: "loading" }
  | { status: "error" };

/**
 * A module's content, loaded on demand (issue 405). Already-loaded content is
 * returned at once, so going back to a lesson never shows the loading state.
 */
export function useModuleBody(slug: string): {
  state: BodyState;
  retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<
    { slug: string; module: LearningModule } | undefined
  >();
  const [failed, setFailed] = useState<
    { slug: string; attempt: number } | undefined
  >();
  const cached = peekModuleBody(slug);

  useEffect(() => {
    if (peekModuleBody(slug)) return;
    let current = true;
    loadModuleBody(slug).then(
      (module) => {
        if (!current) return;
        if (module) setLoaded({ slug, module });
        else setFailed({ slug, attempt });
      },
      () => {
        if (current) setFailed({ slug, attempt });
      },
    );
    return () => {
      current = false;
    };
  }, [slug, attempt]);

  const module = cached ?? (loaded?.slug === slug ? loaded.module : undefined);
  const state: BodyState = module
    ? { status: "ready", module }
    : failed?.slug === slug && failed.attempt === attempt
      ? { status: "error" }
      : { status: "loading" };
  return { state, retry: () => setAttempt((n) => n + 1) };
}
