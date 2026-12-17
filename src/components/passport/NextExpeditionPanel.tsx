import { useMemo } from "react";

import { trailGuide } from "../../atlas/trail-guide";
import { LEVEL_LABELS } from "../../passport/definitions";
import { nextExpedition, type Candidate } from "../../passport/recommendations";
import { destinationLink, resolveDestination } from "../../passport/recommendations/resolve";
import { useProgress } from "../../progress/ProgressProvider";
import { RULE_NAMES, trailGuideReason } from "../atlas/trail-guide-words";
import { ButtonLink } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { TextLink } from "../ui/lists";
import { competencyTitle } from "./labels";
import { NEXT_EXPEDITION_WORDS, credentialPhrase, evidenceWanted } from "./next-expedition-words";
import { usePassport } from "./passport-state";
import { REGISTRY } from "./passport-registry";
import { qualificationPath, SEALS_PATH, STAMPS_PATH } from "./paths";

const credentialHref = (candidate: Candidate) => {
  const { kind, id } = candidate.reason.credential;
  return kind === "qualification" ? qualificationPath(id) : kind === "stamp" ? STAMPS_PATH : SEALS_PATH;
};

/**
 * The Next Expedition (7.6, issue 120; P6-08-05): one destination that can
 * produce evidence a stamp, seal or qualification still lacks, and why; the
 * Trail Guide's suggestion when none can; or a plain statement. It suggests;
 * it never ranks the learner or claims what they know.
 */
export function NextExpeditionPanel() {
  const { evaluation } = usePassport();
  const { progress, loadStatus } = useProgress();
  const result = useMemo(
    () => nextExpedition({ registry: REGISTRY, evaluation, resolve: resolveDestination, fallback: () => trailGuide({ atlas: { progress, loadStatus } }) }),
    [evaluation, progress, loadStatus],
  );

  return (
    <section aria-labelledby="next-expedition-heading" className="space-y-3 rounded-panel border border-ff-border bg-ff-surface p-4 sm:p-6 print:hidden">
      <h2 id="next-expedition-heading" className="flex items-center gap-2 font-display text-card font-bold text-ff-heading">
        <Icon name="trail" />
        Next Expedition
      </h2>
      {result.kind === "unknown" ? (
        <p className="text-body text-ff-muted">{NEXT_EXPEDITION_WORDS.unknown}</p>
      ) : result.kind === "none" ? (
        <p className="text-body text-ff-muted">{NEXT_EXPEDITION_WORDS.none}</p>
      ) : result.kind === "trail-guide" ? (
        <TrailGuideFallback target={result.recommendation.target} reason={trailGuideReason(result.recommendation, undefined, (id) => destinationLink(id)?.title ?? id)} rule={RULE_NAMES[result.recommendation.rule]} />
      ) : (
        <Gap serves={result.suggestion.serves} destinationId={result.suggestion.destinationId} others={result.others} />
      )}
    </section>
  );
}

function Gap({ destinationId, serves, others }: { destinationId: string; serves: Candidate[]; others: number }) {
  const target = destinationLink(destinationId);
  if (!target) return <p className="text-body text-ff-muted">{NEXT_EXPEDITION_WORDS.none}</p>;
  const [best] = serves;
  const { reason } = best;
  const more = serves.length - 1;
  return (
    <div className="space-y-3">
      <p className="font-mono text-meta uppercase text-ff-muted">{NEXT_EXPEDITION_WORDS.kicker}</p>
      <p className="text-card font-semibold">{target.title}</p>
      <p className="text-body">
        <span className="font-semibold">Why: </span>
        It can show {evidenceWanted(reason.match, reason.activity)}, which{" "}
        <TextLink to={credentialHref(best)}>{credentialPhrase(reason.credential)}</TextLink>
        {reason.competency ? ` asks for (${competencyTitle(reason.competency.id)} at ${LEVEL_LABELS[reason.competency.level]})` : " asks for"}. Counted so far: {reason.counted} of{" "}
        {reason.required}.
      </p>
      {(more > 0 || others > 0) && (
        <p className="text-body text-ff-muted">
          {more > 0 && (more === 1 ? "It would help with 1 other open requirement too. " : `It would help with ${more} other open requirements too. `)}
          {others > 0 && (others === 1 ? "1 other destination could also help." : `${others} other destinations could also help.`)}
        </p>
      )}
      <ButtonLink to={target.href} icon="arrow">
        {NEXT_EXPEDITION_WORDS.open[target.kind]}
      </ButtonLink>
    </div>
  );
}

function TrailGuideFallback({ target: id, reason, rule }: { target: string; reason: string; rule: string }) {
  const target = destinationLink(id);
  if (!target) return <p className="text-body text-ff-muted">{NEXT_EXPEDITION_WORDS.none}</p>;
  return (
    <div className="space-y-3">
      <p className="text-body text-ff-muted">{NEXT_EXPEDITION_WORDS.fallback}</p>
      <p className="font-mono text-meta uppercase text-ff-muted">Trail Guide: {rule}</p>
      <p className="text-card font-semibold">{target.title}</p>
      <p className="text-body">
        <span className="font-semibold">Why: </span>
        {reason}
      </p>
      <ButtonLink to={target.href} icon="arrow">
        {NEXT_EXPEDITION_WORDS.open[target.kind]}
      </ButtonLink>
    </div>
  );
}
