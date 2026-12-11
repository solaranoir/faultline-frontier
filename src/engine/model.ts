import type { RandomStream } from "./random";
import type { EventDraft, ScheduledEvent } from "./scheduler";

export type RangeControl = {
  id: string;
  label: string;
  kind: "range";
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
  options: { value: string; label: string }[];
  default: string;
};

export type ControlSpec = RangeControl | ChoiceControl;
export type ControlValues = Record<string, number | string>;

export type MetricSpec = {
  id: string;
  label: string;
  unit: string;
  description: string;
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
};

// The registry stores models with their types erased.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyModel = SimulationModel<any, string, any>;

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
