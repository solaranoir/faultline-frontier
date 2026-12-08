import type { ReactNode } from "react";

type Props = {
  state: string;
  isInitial: boolean;
  /** The step's metrics, shown in the same readout. */
  children?: ReactNode;
};

/**
 * The Systems Lab readout (#98): the simulation's actual state, and below it
 * the step's metrics, on the dark Operations Terminal surface. Only the
 * authored values appear; nothing is charted or invented.
 */
export function SimulationState({ state, isInitial, children }: Props) {
  return (
    <section
      aria-label="System state"
      className="min-w-0 space-y-5 rounded-panel bg-ff-code-surface p-5 text-ff-code-text"
    >
      <div>
        <p className="font-mono text-meta uppercase">
          {isInitial ? "Initial system state" : "Current system state"}
        </p>
        <p data-testid="system-state" className="mt-2 font-mono text-xl font-semibold">
          {state}
        </p>
      </div>
      {children}
    </section>
  );
}
