import { DESTINATION_STATUS_LABELS, type DestinationStatus } from "../../atlas/selectors";
import { Icon, type IconName } from "../ui/Icon";

const ICONS: Record<DestinationStatus, IconName> = {
  "not-started": "minus",
  "in-progress": "clock",
  cleared: "check",
  unknown: "info",
};

/** A mission's status as words and an icon, never colour alone. */
export function DestinationStatusLabel({ status }: { status: DestinationStatus }) {
  return (
    <span className="inline-flex items-center gap-1 text-caption font-semibold text-ff-text">
      <Icon name={ICONS[status]} />
      {DESTINATION_STATUS_LABELS[status]}
    </span>
  );
}

/** Says once, at the top of a page, why no progress is shown (issue 348: unknown is not zero). */
export function ProgressUnavailableNotice() {
  return (
    <p className="flex items-start gap-2 rounded-panel border border-ff-border bg-ff-surface p-4 text-body">
      <Icon name="info" className="mt-1 shrink-0" />
      <span>
        <strong className="font-semibold">Progress unavailable.</strong> Your saved progress couldn't be read in this
        browser, so the atlas shows no counts instead of zero. Your lessons still work as usual.
      </span>
    </p>
  );
}
