import { getLessonPath } from "../../content/registry";
import type { MissionState, TrailProgressSummary } from "../../home/selectors";
import { buttonClasses, ButtonLink } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { Panel } from "../ui/Panel";
import { MissionStatus } from "./MissionStatus";
import { TrailProgress } from "./TrailProgress";

type MissionControlProps = {
  state: MissionState;
  summary: TrailProgressSummary;
  /** Id of the catalog heading that "Review the Trail" scrolls to. */
  trailAnchor: string;
};

/**
 * Trail progress and the next mission, holding the page's single primary
 * learning CTA (#75). Progress and next mission sit 3fr/2fr from 768px and
 * stack below it.
 */
export function MissionControl({ state, summary, trailAnchor }: MissionControlProps) {
  return (
    <Panel as="section" aria-labelledby="mission-control-heading" className="space-y-4">
      <h2 id="mission-control-heading" className="font-display text-section font-bold text-ff-heading">
        Mission Control
      </h2>
      <div className="grid gap-6 md:grid-cols-[3fr_2fr] md:items-start">
        <TrailProgress summary={summary} />
        <NextMission state={state} trailAnchor={trailAnchor} />
      </div>
    </Panel>
  );
}

function NextMission({ state, trailAnchor }: { state: MissionState; trailAnchor: string }) {
  if (state.kind === "empty") {
    return (
      <p className="text-body text-ff-muted">
        No lessons are on the trail yet. New missions will appear here as soon as they're added.
      </p>
    );
  }

  if (state.kind === "complete") {
    return (
      <div className="space-y-3">
        <p className="inline-flex items-center gap-2 text-body font-semibold text-ff-text">
          <Icon name="check" />
          Every lesson on the trail is cleared.
        </p>
        <p>
          <a href={`#${trailAnchor}`} className={buttonClasses({ variant: "primary" })}>
            <Icon name="trail" />
            Review the Trail
          </a>
        </p>
      </div>
    );
  }

  const { lesson } = state.next.module;
  const verb = state.kind === "first-visit" ? "Start" : "Resume";
  return (
    <div className="min-w-0 space-y-3">
      <p className="font-mono text-meta uppercase text-ff-muted">
        {state.kind === "first-visit" ? "Your first mission" : "Next mission"}
      </p>
      <p className="text-card font-semibold text-ff-heading [overflow-wrap:anywhere]">{lesson.title}</p>
      {state.kind === "returning" && <MissionStatus completion={state.next.completion} />}
      <p>
        <ButtonLink to={getLessonPath(lesson.slug)} icon="arrow" className="max-w-full">
          {verb}
          <span className="sr-only">: {lesson.title}</span>
        </ButtonLink>
      </p>
    </div>
  );
}
