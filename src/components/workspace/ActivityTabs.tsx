import { Link } from "react-router-dom";

import { Icon } from "../ui/Icon";
import type { WorkspaceTab, WorkspaceTabKind } from "./workspace-tabs";

type ActivityTabsProps = {
  tabs: readonly WorkspaceTab[];
  active: WorkspaceTabKind;
};

/**
 * The lesson's activities as tabs (#86). They are links between the existing
 * routes (decided in issue 237), so deep links, history and titles keep working;
 * the current one carries aria-current="page". They wrap rather than scroll,
 * so every tab stays visible and reachable by keyboard at 320px.
 */
export function ActivityTabs({ tabs, active }: ActivityTabsProps) {
  return (
    <nav aria-label="Lesson activities">
      <ul className="flex flex-wrap gap-x-1 gap-y-1 border-b border-ff-border">
        {tabs.map((tab) => {
          const current = tab.kind === active;
          return (
            <li key={tab.kind} className="-mb-px">
              <Link
                to={tab.path}
                aria-current={current ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-2 border-b-2 px-3 py-2 text-caption font-semibold ${
                  current
                    ? "border-ff-accent text-ff-heading"
                    : "border-transparent text-ff-muted hover:border-ff-border hover:text-ff-text"
                }`}
              >
                {tab.complete ? (
                  <Icon name="check" className="text-ff-success" />
                ) : (
                  <span
                    aria-hidden="true"
                    className="inline-block size-[0.875em] shrink-0 rounded-full border-2 border-ff-muted"
                  />
                )}
                {tab.label}
                {tab.complete && <span className="sr-only"> (done)</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
