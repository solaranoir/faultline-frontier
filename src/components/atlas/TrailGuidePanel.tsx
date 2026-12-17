import { destinationPath, destinationsById } from "../../atlas/destinations";
import { networkPath } from "../../atlas/network";
import type { AtlasProgress } from "../../atlas/selectors";
import { trailGuide } from "../../atlas/trail-guide";
import type { AtlasRoute } from "../../content/atlas/schemas";
import { ButtonLink } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { TextLink } from "../ui/lists";
import { RULE_NAMES, trailGuideReason } from "./trail-guide-words";

/**
 * The Trail Guide (P5-07-09): one suggestion, the reason, and the records
 * it's based on, or a plain statement that there's nothing to suggest. It
 * suggests; it never ranks the learner or claims what they know.
 */
export function TrailGuidePanel({ atlas, route }: { atlas: AtlasProgress; route?: AtlasRoute }) {
  const recommendation = trailGuide({ atlas, route });
  const title = (id: string) => destinationsById.get(id)?.title ?? id;
  const target = recommendation ? destinationsById.get(recommendation.target) : undefined;

  return (
    <section aria-labelledby="trail-guide-heading" className="space-y-3 rounded-panel border border-ff-border bg-ff-surface p-4 sm:p-6">
      <h2 id="trail-guide-heading" className="flex items-center gap-2 font-display text-card font-bold text-ff-heading">
        <Icon name="trail" />
        Trail Guide
      </h2>
      {atlas.loadStatus !== "loaded" ? (
        <p className="text-body text-ff-muted">Progress unavailable, so the Trail Guide has no suggestion. Every route and mission is still open.</p>
      ) : !recommendation || !target ? (
        <p className="text-body text-ff-muted">Nothing to suggest right now: everything here is cleared and every lab has been run.</p>
      ) : (
        <div className="space-y-3">
          <p className="font-mono text-meta uppercase text-ff-muted">{RULE_NAMES[recommendation.rule]}</p>
          <p className="text-card font-semibold">{target.title}</p>
          <p className="text-body">
            <span className="font-semibold">Why: </span>
            {trailGuideReason(recommendation, route, title)}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <ButtonLink to={target.href} icon="arrow">
              {target.kind === "lab" ? "Open the lab" : "Open the mission"}
            </ButtonLink>
            <TextLink to={destinationPath(target)} className="inline-flex min-h-11 items-center">
              Briefing
            </TextLink>
            {recommendation.rule === "related-mission" && (
              <TextLink to={networkPath(recommendation.target)} className="inline-flex min-h-11 items-center">
                See the connection
              </TextLink>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
