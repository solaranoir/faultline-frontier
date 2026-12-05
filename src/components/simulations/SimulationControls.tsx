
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
      <button
        type="button"
        onClick={onReset}
        className="min-h-11 rounded-control border border-ff-accent px-4 py-2 font-semibold text-ff-accent hover:shadow-[inset_0_0_0_2px_currentColor]"
      >
        Reset
      </button>

      <div className="flex gap-2">
        <button
          type="button"
          disabled={!canGoBack}
          onClick={onBack}
          className="min-h-11 rounded-control border border-ff-accent px-4 py-2 font-semibold text-ff-accent enabled:hover:shadow-[inset_0_0_0_2px_currentColor] disabled:cursor-not-allowed disabled:opacity-55"
        >
          Previous
        </button>

        <button
          type="button"
          disabled={!canGoNext}
          onClick={onNext}
          className="min-h-11 rounded-control border border-ff-accent bg-ff-accent px-4 py-2 font-semibold text-ff-accent-foreground enabled:hover:shadow-[inset_0_0_0_2px_currentColor] disabled:cursor-not-allowed disabled:opacity-55"

        >
          Next
        </button>
      </div>
    </div>
  );
}

