import { Link, useParams } from "react-router-dom";

import { expeditionLinks } from "../../content/expeditions/catalog";
import { getExpedition } from "../../content/expeditions";
import { useRunner } from "../../runner/RunnerProvider";
import { NotFoundPage } from "../learning/NotFoundPage";
import { ExpeditionWorkspace } from "./ExpeditionWorkspace";

/** /expeditions/:slug. Loaded lazily with the expedition content (ADR 0005 §10). */
export default function ExpeditionPage() {
  const { slug } = useParams<{ slug: string }>();
  const link = expeditionLinks.find((l) => l.slug === slug);
  const expedition = link ? getExpedition(link.id) : undefined;
  const runnerConfig = useRunner();

  if (!expedition) return <NotFoundPage />;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-10">
      <Link to="/" className="inline-flex min-h-11 items-center text-sm text-teal-400 underline">
        Back to the trail
      </Link>
      <ExpeditionWorkspace key={expedition.id} expedition={expedition} runnerConfig={runnerConfig} />
    </main>
  );
}
