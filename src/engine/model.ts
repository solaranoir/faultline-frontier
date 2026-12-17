import type { ActiveFault, FaultTypeSpec, TargetSpec } from "./faults";
import type { TopologySpec } from "./topology";
import type { RandomStream } from "./random";
import type { EventDraft, ScheduledEvent } from "./scheduler";

/**
 * When a control change takes effect (7.4, #87). "live" applies at the next
 * event boundary; "restart" is fixed for a run, so changing it means starting
 * again. The engine rejects a live change to a restart control, not just the UI.
 */
export type ControlApplies = "live" | "restart";

export type RangeControl = {
  id: string;
  label: string;
  kind: "range";
  /** Defaults to "live". */
  applies?: ControlApplies;
  min: number;
  max: number;
  step: number;
  unit: string;
  default: number;
};

export type ChoiceControl = {
  id: string;
  label: string;
  kind: "choice";
  /** Defaults to "live". */
  applies?: ControlApplies;
  options: { value: string; label: string }[];
  default: string;
};

export type ControlSpec = RangeControl | ChoiceControl;
export type ControlValues = Record<string, number | string>;

/**
 * Which outcome a count belongs to (7.4 ticket 104, ENGINE.md: "distinguish
 * rejected, failed, timed out, succeeded and in-flight"), so the workspace
 * never lumps them together.
 */
export type MetricOutcome = "succeeded" | "failed" | "rejected" | "timed-out" | "in-flight";

export type MetricSpec = {
  id: string;
  label: string;
  unit: string;
  description: string;
  /** What a rate or share is out of, in words: required for "%" metrics. */
  denominator?: string;
  outcome?: MetricOutcome;
};

/** null means "no samples yet", never a made-up zero. */
export type MetricValues = Record<string, number | null>;

export type ModelContext<Type extends string, Payload> = {
  readonly now: number;
  /** Schedule an event. Returns its id, the token for `cancel`. */
  schedule(draft: EventDraft<Type, Payload>): string;
  /** Cancel a pending event, such as a timeout whose response arrived. */
  cancel(id: string): boolean;
  random(stream: string): RandomStream;
  /** A keyed draw in [0, 1): the same for the same stream and key in any run with this seed. */
  draw(stream: string, key: string): number;
  /** Faults active now on this target, and only this target. */
  faults(target: string): ActiveFault[];
};

/**
 * A simulation model: data-free logic registered under an ID and version.
 * Handlers may update the state they are given; the engine owns it and
 * exposes only derived metrics to the UI.
 */
export type SimulationModel<State, Type extends string, Payload> = {
  id: string;
  version: number;
  controls: ControlSpec[];
  metrics: MetricSpec[];
  /** Parts of the system a fault can be placed on (7.4). */
  targets?: TargetSpec[];
  /** The faults this model understands (7.4). None means it takes no faults. */
  faultTypes?: FaultTypeSpec[];
  /**
   * The system drawn in the lab workspace (7.4, #87): presentation only. It
   * never affects a run, so adding or changing it leaves every trace hash alone.
   */
  topology?: TopologySpec;
  init(context: ModelContext<Type, Payload>, controls: ControlValues): State;
  handle(
    state: State,
    event: ScheduledEvent<Type, Payload>,
    context: ModelContext<Type, Payload>,
  ): void;
  applyControls(
    state: State,
    controls: ControlValues,
    context: ModelContext<Type, Payload>,
  ): void;
  measure(state: State, now: number): MetricValues;
  /** Called when a fault on one of its targets starts or ends, before events at that instant. */
  onFault?(
    state: State,
    fault: ActiveFault,
    phase: "active" | "resolved",
    context: ModelContext<Type, Payload>,
  ): void;
};

// The registry stores models with their types erased.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyModel = SimulationModel<any, string, any>;

export const controlApplies = (spec: ControlSpec): ControlApplies => spec.applies ?? "live";

/** Fill defaults and reject unknown, out-of-range or off-step values. */
export function validateControls(
  specs: ControlSpec[],
  values: ControlValues = {},
): ControlValues {
  const known = new Set(specs.map((spec) => spec.id));
  for (const key of Object.keys(values)) {
    if (!known.has(key)) throw new Error(`unknown control: ${key}`);
  }

  const result: ControlValues = {};
  for (const spec of specs) {
    const value = values[spec.id] ?? spec.default;
    if (spec.kind === "range") {
      const steps = (Number(value) - spec.min) / spec.step;
      if (
        typeof value !== "number" ||
        value < spec.min ||
        value > spec.max ||
        Math.abs(steps - Math.round(steps)) > 1e-9
      ) {
        throw new Error(`invalid value for ${spec.id}: ${value}`);
      }
    } else if (!spec.options.some((option) => option.value === value)) {
      throw new Error(`invalid value for ${spec.id}: ${value}`);
    }
    result[spec.id] = value;
  }
  return result;
}
