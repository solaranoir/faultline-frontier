import { Link } from "react-router-dom";

import {
  destinationPath,
  difficultyLabel,
  relationshipLinks,
  territoryTitle,
  type Destination,
} from "../../atlas/destinations";
import { networkPath } from "../../atlas/network";
import { destinationStatus, labRunCount, type AtlasProgress } from "../../atlas/selectors";
import { LessonArtwork } from "../home/LessonArtwork";
import { ButtonLink } from "../ui/Button";
import { Chip, ChipList } from "../ui/Chip";
import { ItemList, TextLink } from "../ui/lists";
import { DestinationStatusLabel } from "./AtlasStatus";

type DestinationBriefingProps = {
  destination: Destination;
  atlas: AtlasProgress;
  /** Heading level: 2 in the inspector, 3 inline under a list item. */
  level: 2 | 3;
  /** Where "Close details" goes: the same view with nothing selected. */
  closeTo: string;
};

/**
 * The destination briefing (P5-05-03): what the destination is, its
 * objectives and activities as links to the existing routes, its concepts
 * and its relationships. Metadata it doesn't have is left out, never shown
 * empty. Reads progress only through the adapter.
 */
export function DestinationBriefing({ destination, atlas, level, closeTo }: DestinationBriefingProps) {
  const Heading = level === 2 ? "h2" : "h3";
  const Sub = level === 2 ? "h3" : "h4";
  const status = destinationStatus(destination, atlas);
  const links = relationshipLinks(destination.nodeId);

  return (
    <article aria-label={`${destination.title} briefing`} className="min-w-0 space-y-5 [overflow-wrap:anywhere]">
      <div className="flex gap-4">
        {destination.kind === "mission" && (
          <LessonArtwork slug={destination.lessonSlug} category={destination.category} className="w-[72px] sm:w-[96px]" />
        )}
        <div className="min-w-0 space-y-2">
          <p className="font-mono text-meta uppercase text-ff-muted">
            {destination.kind === "mission" ? "Mission" : "Lab"} · {territoryTitle(destination.territoryId)}
          </p>
          <Heading className="font-display text-card font-bold text-ff-heading">{destination.title}</Heading>
          {status && <DestinationStatusLabel status={status} />}
          {destination.kind === "lab" && <LabRuns destination={destination} atlas={atlas} />}
        </div>
      </div>

      {destination.kind === "mission" && (
        <ChipList label="Details">
          {[
            <Chip key="difficulty" srLabel="Difficulty:">
              {difficultyLabel(destination.difficulty)}
            </Chip>,
            <Chip key="duration" icon="clock" srLabel="Duration:">
              {destination.estimatedMinutes} min
            </Chip>,
          ]}
        </ChipList>
      )}

      <p className="text-body">{destination.summary}</p>

      {destination.kind === "lab" && (
        <p className="text-caption text-ff-muted">
          A lab on <TextLink to={destination.href.replace(/\/lab$/, "")}>{destination.lessonTitle}</TextLink>. Labs are
          extra practice: they never count toward mission totals.
        </p>
      )}

      <ButtonLink to={destination.href} icon="arrow">
        {destination.kind === "mission" ? "Open the mission" : "Open the lab"}
      </ButtonLink>

      {destination.kind === "mission" && destination.objectives.length > 0 && (
        <section className="space-y-2">
          <Sub className="font-semibold text-ff-heading">Objectives</Sub>
          <ItemList items={[...destination.objectives]} />
        </section>
      )}

      {destination.kind === "mission" && destination.activities.length > 1 && (
        <section className="space-y-2">
          <Sub className="font-semibold text-ff-heading">Activities</Sub>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {destination.activities.map((activity) => (
              <li key={activity.href}>
                <TextLink to={activity.href} className="inline-flex min-h-11 items-center">
                  {activity.label}
                </TextLink>
              </li>
            ))}
          </ul>
        </section>
      )}

      {destination.concepts.length > 0 && (
        <section className="space-y-2">
          <Sub className="font-semibold text-ff-heading">Concepts</Sub>
          <dl className="space-y-2">
            {destination.concepts.map((concept) => (
              <div key={concept.id}>
                <dt className="font-semibold">
                  <TextLink to={networkPath(`concept:${concept.id}`)}>{concept.title}</TextLink>
                </dt>
                {concept.definition && <dd className="text-caption text-ff-muted">{concept.definition}</dd>}
              </div>
            ))}
          </dl>
        </section>
      )}

      {links.length > 0 && (
        <section className="space-y-2">
          <Sub className="font-semibold text-ff-heading">Connections</Sub>
          <ul className="space-y-2">
            {links.map((link) => (
              <li key={`${link.label}|${link.destination.nodeId}`} className="text-caption">
                <span className="font-mono text-meta uppercase text-ff-muted">{link.label}</span>{" "}
                <TextLink to={destinationPath(link.destination)} className="inline-flex min-h-11 items-center">
                  {link.destination.title}
                </TextLink>
                {link.destination.territoryId !== destination.territoryId && (
                  <span className="text-ff-muted"> ({territoryTitle(link.destination.territoryId)})</span>
                )}
                <p className="text-ff-muted">{link.explanation}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="flex flex-wrap gap-x-4">
        <TextLink to={networkPath(destination.nodeId)} className="inline-flex min-h-11 items-center text-caption">
          Explore its connections
        </TextLink>
        <Link to={closeTo} className="inline-flex min-h-11 items-center text-caption text-ff-accent underline underline-offset-4">
          Close details
        </Link>
      </p>
    </article>
  );
}

function LabRuns({ destination, atlas }: { destination: Extract<Destination, { kind: "lab" }>; atlas: AtlasProgress }) {
  const runs = labRunCount(destination, atlas);
  if (runs === undefined) return <DestinationStatusLabel status="unknown" />;
  return (
    <p className="text-caption font-semibold text-ff-text">
      {runs === 0 ? "Not run yet" : runs === 1 ? "Run once" : `Run ${runs} times`}
    </p>
  );
}
