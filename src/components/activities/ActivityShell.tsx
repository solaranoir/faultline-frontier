import type { ReactNode } from "react";

import { Icon, type IconName } from "../ui/Icon";

type ActivityShellProps = {
  /** The activity's name as the tabs show it (#86 kept the existing names). */
  name: string;
  icon: IconName;
  /** Optional detail after the name, from the activity's data (e.g. the simulation's category). */
  detail?: string;
  /** Accessible name of the region; unchanged from the player it wraps. */
  label: string;
  /** Tighter padding for wide content such as the code editor. */
  compact?: boolean;
  children: ReactNode;
};

/**
 * The frame shared by the lesson activities (#98): Systems Lab, Field Check and
 * Engineering Bench in the 7.3 contracts. A dark title band in the Operations
 * Terminal style names the activity; the body is the existing player, whose
 * behaviour the shell never touches. Code-text on the code surface is the
 * band's only colour pair (14.8:1 or better, contrast.test.ts). It clips its
 * corners with overflow: clip, not hidden, so a sticky bar inside it (the
 * lab's run controls) still sticks.
 */
export function ActivityShell({ name, icon, detail, label, compact = false, children }: ActivityShellProps) {
  return (
    <section
      aria-label={label}
      className="min-w-0 overflow-clip rounded-panel border border-ff-border bg-ff-surface [overflow-wrap:anywhere]"
    >
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 bg-ff-code-surface px-5 py-3 font-mono text-meta font-medium uppercase text-ff-code-text">
        <Icon name={icon} className="size-4" />
        <span>{name}</span>
        {detail && (
          <>
            <span aria-hidden="true">/</span>
            <span>{detail}</span>
          </>
        )}
      </p>
      <div className={`space-y-6 ${compact ? "p-4 sm:p-6" : "p-5 sm:p-6"}`}>{children}</div>
    </section>
  );
}
