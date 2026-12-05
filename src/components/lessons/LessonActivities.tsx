import { Link } from "react-router-dom";

import type { LessonActivity } from "./lesson-activities";

type Props = {
  activities: LessonActivity[];
};

/** Compact links shown under the lesson header. */
export function ActivityStrip({ activities }: Props) {
  if (activities.length === 0) return null;

  return (
    <nav aria-label="Lesson activities">
      <ul className="flex flex-wrap gap-2 text-sm">
        {activities.map((activity) => (
          <li key={activity.kind}>
            <Link
              to={activity.path}
              className="inline-flex items-center gap-2 rounded-full border border-white/20 px-3 py-1 hover:border-frontier-amber"
            >
              <span aria-hidden="true">{activity.complete ? "✓" : "○"}</span>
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
      <h2 id="activities-heading" className="text-2xl font-bold text-amber-400">
        Continue your expedition
      </h2>

      <div className="grid gap-4 sm:grid-cols-2">
        {activities.map((activity) => (
          <article
            key={activity.kind}
            className="flex flex-col rounded-xl border border-slate-700 bg-slate-800 p-5"
          >
            <p className="text-xs uppercase tracking-wider text-frontier-teal">
              {activity.label}
            </p>
            <h3 className="mt-1 text-lg font-semibold">{activity.title}</h3>
            <p className="mt-2 flex-1 text-sm text-slate-300">
              {activity.detail}
              {activity.complete && " · ✓ Done"}
            </p>

            <Link
              to={activity.path}
              aria-label={`${activity.complete ? "Revisit" : "Start"} ${activity.label}: ${activity.title}`}
              className="mt-4 inline-block self-start rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950"
            >
              {activity.complete ? "Revisit" : "Start"}
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}
