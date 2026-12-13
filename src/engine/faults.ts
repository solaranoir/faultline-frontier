import {
  validateControls,
  type ControlSpec,
  type ControlValues,
} from "./model";

/**
 * Faults (7.4, #103): data, never code. A model declares the fault types it
 * understands; a lab or the learner configures a fault by naming one, a
 * target, when it starts, how long it lasts and its parameters. The engine
 * validates it, turns it into activation and resolution events, and shows a
 * model only the faults on the target it asks about.
 *
 * Lifecycle (fault-lifecycle.svg): configured → scheduled → active → resolved.
 */

export type FaultOverlap =
  /** A second fault of this type on the same target can't overlap the first. */
  | { kind: "reject" }
  /** Overlapping faults all apply; `rule` says how, in words, for the learner and reviewer. */
  | { kind: "combine"; rule: string };

export type FaultTypeSpec = {
  id: string;
  label: string;
  description: string;
  /** Targets this fault can be placed on, by the model's target ids. */
  targets: string[];
  params: ControlSpec[];
  overlap: FaultOverlap;
  /** Whether a lab may schedule it before the run, and inject it while running. */
  mutability: { scheduled: boolean; runtime: boolean };
  /**
   * A scenario's hidden cause: the learner view must not list or name this
   * fault before the reveal. An export may include it. The engine treats it
   * like any other fault.
   */
  concealed?: boolean;
};

export type TargetSpec = { id: string; label: string };

/** A configured fault. `durationMs: null` lasts until the run ends. */
export type FaultPolicy = {
  id: string;
  type: string;
  target: string;
  atMs: number;
  durationMs: number | null;
  params: ControlValues;
};

export type FaultPhase = "configured" | "scheduled" | "active" | "resolved";

/** What a model sees: a fault active on the target it asked about. */
export type ActiveFault = {
  id: string;
  type: string;
  target: string;
  params: ControlValues;
  sinceMs: number;
  untilMs: number | null;
};

export const FAULT_ACTIVATE = "engine:fault-activate";
export const FAULT_RESOLVE = "engine:fault-resolve";

export type FaultEventPayload = { faultId: string };

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,47}$/;

export class FaultRejected extends Error {}

function overlaps(a: FaultPolicy, b: FaultPolicy): boolean {
  const aEnd = a.durationMs === null ? Infinity : a.atMs + a.durationMs;
  const bEnd = b.durationMs === null ? Infinity : b.atMs + b.durationMs;
  return a.atMs < bEnd && b.atMs < aEnd;
}

/**
 * Check a fault against the model's declared types and the faults already
 * configured, and fill in its parameter defaults. Throws FaultRejected with
 * a reason a learner can read.
 */
export function validateFault(
  types: FaultTypeSpec[],
  targets: TargetSpec[],
  policy: FaultPolicy,
  existing: FaultPolicy[],
  options: {
    when: "scheduled" | "runtime";
    nowMs: number;
    horizonMs: number;
    allowedTypes?: string[];
  },
): FaultPolicy {
  if (!ID_PATTERN.test(policy.id))
    throw new FaultRejected(`invalid fault id: ${policy.id}`);
  if (existing.some((fault) => fault.id === policy.id)) {
    throw new FaultRejected(`duplicate fault id: ${policy.id}`);
  }
  const spec = types.find((type) => type.id === policy.type);
  if (!spec) throw new FaultRejected(`unknown fault type: ${policy.type}`);
  if (options.allowedTypes && !options.allowedTypes.includes(spec.id)) {
    throw new FaultRejected(`this lab doesn't offer ${spec.id}`);
  }
  if (!spec.mutability[options.when]) {
    throw new FaultRejected(
      options.when === "runtime"
        ? `${spec.id} can't be injected during a run`
        : `${spec.id} can't be scheduled`,
    );
  }
  if (
    !targets.some((target) => target.id === policy.target) ||
    !spec.targets.includes(policy.target)
  ) {
    throw new FaultRejected(`${spec.id} can't target ${policy.target}`);
  }
  if (
    !Number.isSafeInteger(policy.atMs) ||
    policy.atMs < options.nowMs ||
    policy.atMs > options.horizonMs
  ) {
    throw new FaultRejected(
      `fault ${policy.id} starts outside the run: ${policy.atMs} ms`,
    );
  }
  if (
    policy.durationMs !== null &&
    (!Number.isSafeInteger(policy.durationMs) || policy.durationMs <= 0)
  ) {
    throw new FaultRejected(`fault ${policy.id} needs a positive duration`);
  }

  let params: ControlValues;
  try {
    params = validateControls(spec.params, policy.params);
  } catch (error) {
    throw new FaultRejected(`fault ${policy.id}: ${(error as Error).message}`);
  }

  const result = { ...policy, params };
  if (spec.overlap.kind === "reject") {
    const clash = existing.find(
      (fault) =>
        fault.type === spec.id &&
        fault.target === policy.target &&
        overlaps(fault, result),
    );
    if (clash)
      throw new FaultRejected(
        `${policy.id} overlaps ${clash.id}: ${spec.id} faults can't overlap`,
      );
  }
  return result;
}

/** Overlap helpers for "combine" rules, so models state them once. */
export const combine = {
  /** Independent chances: 1 − Π(1 − p). Percentages in, probability out. */
  independentPercent(faults: ActiveFault[], param: string): number {
    return (
      1 -
      faults.reduce(
        (keep, fault) => keep * (1 - Number(fault.params[param]) / 100),
        1,
      )
    );
  },
  /** Delays add up. */
  sum(faults: ActiveFault[], param: string): number {
    return faults.reduce(
      (total, fault) => total + Number(fault.params[param]),
      0,
    );
  },
};
