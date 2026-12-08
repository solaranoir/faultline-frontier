import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";

type CatalogEmptyStateProps =
  | { reason: "empty-curriculum" }
  | { reason: "no-matches"; onReset: () => void };

/** Says why the trail shows nothing, and offers a way back when filters caused it (#77). */
export function CatalogEmptyState(props: CatalogEmptyStateProps) {
  if (props.reason === "empty-curriculum") {
    return (
      <p className="flex items-start gap-2 rounded-panel border border-ff-border bg-ff-surface p-4 text-body text-ff-muted">
        <Icon name="info" className="mt-1" />
        The trail has no lessons yet. Check back soon.
      </p>
    );
  }
  return (
    <div className="space-y-3 rounded-panel border border-ff-border bg-ff-surface p-4">
      <p className="flex items-start gap-2 text-body text-ff-text">
        <Icon name="info" className="mt-1" />
        No lessons match these filters.
      </p>
      <Button variant="secondary" icon="reset" onClick={props.onReset}>
        Show every lesson
      </Button>
    </div>
  );
}
