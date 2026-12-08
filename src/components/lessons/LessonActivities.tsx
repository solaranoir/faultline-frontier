import { ButtonLink } from "../ui/Button";
import { Icon } from "../ui/Icon";
import type { LessonActivity } from "./lesson-activities";

type Props = {
  activities: LessonActivity[];
};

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

            <ButtonLink
              to={activity.path}
              aria-label={`${activity.complete ? "Revisit" : "Start"} ${activity.label}: ${activity.title}`}
              className="mt-4 self-start"
            >
              {activity.complete ? "Revisit" : "Start"}
            </ButtonLink>
          </article>
        ))}
      </div>
    </section>
  );
}
