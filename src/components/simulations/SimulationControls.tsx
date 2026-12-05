import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";


type Props = {
  canGoBack: boolean;
  canGoNext: boolean;
  onBack: () => void;
  onNext: () => void;
  onReset: () => void;
};

export function SimulationControls({
  canGoBack,
  canGoNext,
  onBack,
  onNext,
  onReset,
}: Props) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Button variant="secondary" icon="reset" onClick={onReset}>
        Reset
      </Button>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={!canGoBack} onClick={onBack}>
          <Icon name="arrow" className="rotate-180" />
          Previous
        </Button>

        <Button disabled={!canGoNext} onClick={onNext}>
          Next
          <Icon name="arrow" />
        </Button>
      </div>
    </div>
  );
}
