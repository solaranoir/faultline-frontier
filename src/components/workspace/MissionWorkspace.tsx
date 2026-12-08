import type { ReactNode } from "react";

import { getModuleActivities, type LearningModule } from "../../content/registry";
import { useProgress } from "../../progress/ProgressProvider";
import { getLessonCompletion } from "../../progress/progress-schema";
import { Breadcrumb, type Crumb } from "../ui/Breadcrumb";
import { MAIN_ID } from "../ui/layout";
import { ActivityTabs } from "./ActivityTabs";
import { FieldIndex, type FieldIndexEntry } from "./FieldIndex";
import { MissionHeader } from "./MissionHeader";
import { workspaceTabs, type WorkspaceTabKind } from "./workspace-tabs";

const CONTENT_WIDTHS = {
  reading: "max-w-3xl",
  standard: "max-w-4xl",
  wide: "max-w-6xl",
} as const;

type MissionWorkspaceProps = {
  module: LearningModule;
  active: WorkspaceTabKind;
  breadcrumb: Crumb[];
  /** The activity's own column width (as before the workspace). */
  width?: keyof typeof CONTENT_WIDTHS;
  /** Field Manual sections, from the presentation registry. An empty list shows no index. */
  index?: readonly FieldIndexEntry[];
  children: ReactNode;
};

/**
 * The lesson workspace (7.3, #86): breadcrumb, compact mission header and the
 * activity tabs above every lesson route, then the active activity. The Field
 * Manual adds its section index beside the text from 1024px. The workspace
 * reads progress and never writes it: opening or switching tabs marks nothing
 * complete. It shares the site shell's width (1152px, as the header and home
 * page do since issue 235) rather than the freeze's 1440px.
 */
export function MissionWorkspace({ module, active, breadcrumb, width = "reading", index = [], children }: MissionWorkspaceProps) {
  const { getLessonProgress } = useProgress();
  const completion = getLessonCompletion(getLessonProgress(module.lesson.slug), getModuleActivities(module));
  const withIndex = index.length > 0;

  return (
    <main
      id={MAIN_ID}
      tabIndex={-1}
      className="mx-auto w-full min-w-0 max-w-6xl px-4 py-10 focus:outline-none sm:px-8"
    >
      <div className="space-y-6">
        <Breadcrumb items={breadcrumb} />
        <MissionHeader lesson={module.lesson} completion={completion} titleIsHeading={active === "manual"} />
        <ActivityTabs tabs={workspaceTabs(module, completion)} active={active} />
      </div>

      {withIndex ? (
        <div className="mt-8 grid gap-6 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-10">
          <FieldIndex entries={index} />
          <div className="min-w-0 max-w-[50rem]">{children}</div>
        </div>
      ) : (
        <div className={`mx-auto mt-8 min-w-0 space-y-6 ${CONTENT_WIDTHS[width]}`}>{children}</div>
      )}
    </main>
  );
}
