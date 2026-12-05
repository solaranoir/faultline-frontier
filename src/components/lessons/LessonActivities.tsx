import { Link } from "react-router-dom";

import { Icon } from "../ui/Icon";
import type { LessonActivity } from "./lesson-activities";

type Props = {
  activities: LessonActivity[];
};

/** Compact links shown under the lesson header. */
export function ActivityStrip({ activities }: Props) {
  if (activities.length === 0) return null;

  return (
    <nav aria-label="Lesson activities">
      <ul className="flex flex-wrap gap-2 text-caption">
        {activities.map((activity) => (
          <li key={activity.kind}>
            <Link
              to={activity.path}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ff-border bg-ff-surface px-4 py-2 hover:border-ff-accent"
            >
              {activity.complete ? (
                <Icon name="check" className="text-ff-success" />
              ) : (
                <span
                  aria-hidden="true"
                  className="inline-block size-[0.875em] shrink-0 rounded-full border-2 border-ff-muted"
                />
              )}
              <span>
                <span className="font-semibold">{activity.label}:</span>{" "}
                {activity.title}
                {activity.complete && <span className="sr-only"> (done)</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Full activity cards at the end of the lesson. */
export function LessonActivities({ activities }: Props) {
  if (activities.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="activities-heading" className="space-y-4">
      <h2 id="activities-heading" className="font-display text-section font-bold text-ff-heading">
        Continue your expedition
      </h2>

      <div className="grid gap-4 sm:grid-cols-2">
        {activities.map((activity) => (
          <article
            key={activity.kind}
            className="flex min-w-0 flex-col rounded-panel border border-ff-border bg-ff-surface p-5"
          >
            <p className="font-mono text-meta uppercase text-ff-muted">
              {activity.label}
            </p>
            <h3 className="mt-1 text-card font-semibold [overflow-wrap:anywhere]">{activity.title}</h3>
            <p className="mt-2 flex-1 text-caption text-ff-muted">
              {activity.detail}
              {activity.complete && (
                <>
                  {" · "}
                  <Icon name="check" className="text-ff-success" /> Done
                </>
              )}
            </p>

            <Link
              to={activity.path}
              aria-label={`${activity.complete ? "Revisit" : "Start"} ${activity.label}: ${activity.title}`}
              className="mt-4 inline-flex min-h-11 items-center self-start rounded-control border border-ff-accent bg-ff-accent px-4 py-2 font-semibold text-ff-accent-foreground hover:shadow-[inset_0_0_0_2px_currentColor]"
            >
              {activity.complete ? "Revisit" : "Start"}
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}
