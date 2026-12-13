import { combine, type ActiveFault, type FaultTypeSpec } from "../../faults";

/**
 * Service failure, latency and response loss (#103, P4-03-05/06): one call
 * to one target, shared by the 7.4 models.
 *
 * A teaching model, not a network simulator. Assumptions:
 * - latency is the base time scaled by ±25% jitter, plus any latency faults;
 * - an outage rejects at once (a fast rejection, not a slow failure);
 * - errors and response loss are independent chances, so overlapping faults
 *   combine as 1 − Π(1 − p);
 * - a lost response means the work happened and only the answer vanished:
 *   it is modelled separately from failure, and never as "nothing happened".
 *
 * Every chance is a keyed draw for this call, so faults on one call or one
 * target never change another call's luck.
 */

/** How a call ends, as the caller sees it. Kept distinct everywhere (ENGINE.md). */
export type CallOutcome =
  "succeeded" | "failed" | "rejected" | "timed-out" | "in-flight";

export type CallFate = {
  latencyMs: number;
  result: "ok" | "failed" | "rejected";
  responseLost: boolean;
};

/** A rejection still takes a moment to come back. */
export const REJECT_MS = 1;

export type ServiceBaseline = {
  baseLatencyMs: number;
  errorPercent?: number;
  lossPercent?: number;
};

/** Decide one call's fate from the faults on its target and its own keyed draws. */
export function serviceCall(
  faults: ActiveFault[],
  baseline: ServiceBaseline,
  draw: (aspect: string) => number,
): CallFate {
  const of = (type: string) => faults.filter((fault) => fault.type === type);

  if (of("outage").length > 0) {
    return { latencyMs: REJECT_MS, result: "rejected", responseLost: false };
  }

  const jitter = 0.75 + 0.5 * draw("latency");
  const latencyMs = Math.max(
    1,
    Math.round(baseline.baseLatencyMs * jitter) +
      combine.sum(of("latency"), "extraMs"),
  );

  const errorChance =
    1 -
    (1 - (baseline.errorPercent ?? 0) / 100) *
      (1 - combine.independentPercent(of("errors"), "percent"));
  const lossChance =
    1 -
    (1 - (baseline.lossPercent ?? 0) / 100) *
      (1 - combine.independentPercent(of("response-loss"), "percent"));

  return {
    latencyMs,
    result: draw("error") < errorChance ? "failed" : "ok",
    responseLost: draw("loss") < lossChance,
  };
}

/** The four service fault types, each offered on the targets given. */
export function serviceFaultTypes(on: {
  latency?: string[];
  errors?: string[];
  responseLoss?: string[];
  outage?: string[];
}): FaultTypeSpec[] {
  const both = { scheduled: true, runtime: true };
  const types: FaultTypeSpec[] = [];
  if (on.latency?.length) {
    types.push({
      id: "latency",
      label: "Added latency",
      description: "Every call to the target takes longer.",
      targets: on.latency,
      params: [
        {
          id: "extraMs",
          label: "Extra time",
          kind: "range",
          min: 50,
          max: 5_000,
          step: 50,
          unit: "ms",
          default: 500,
        },
      ],
      overlap: { kind: "combine", rule: "Overlapping latency faults add up." },
      mutability: both,
    });
  }
  if (on.errors?.length) {
    types.push({
      id: "errors",
      label: "Errors",
      description: "Some calls fail outright and change nothing.",
      targets: on.errors,
      params: [
        {
          id: "percent",
          label: "Calls that fail",
          kind: "range",
          min: 5,
          max: 100,
          step: 5,
          unit: "%",
          default: 50,
        },
      ],
      overlap: {
        kind: "combine",
        rule: "Overlapping error faults are independent chances: 1 − Π(1 − p).",
      },
      mutability: both,
    });
  }
  if (on.responseLoss?.length) {
    types.push({
      id: "response-loss",
      label: "Lost responses",
      description: "The work happens, but the answer never arrives.",
      targets: on.responseLoss,
      params: [
        {
          id: "percent",
          label: "Responses lost",
          kind: "range",
          min: 5,
          max: 100,
          step: 5,
          unit: "%",
          default: 100,
        },
      ],
      overlap: {
        kind: "combine",
        rule: "Overlapping loss faults are independent chances: 1 − Π(1 − p).",
      },
      mutability: both,
    });
  }
  if (on.outage?.length) {
    types.push({
      id: "outage",
      label: "Outage",
      description: "The target rejects every call at once.",
      targets: on.outage,
      params: [],
      overlap: {
        kind: "combine",
        rule: "Any active outage rejects every call; overlapping outages change nothing more.",
      },
      mutability: both,
    });
  }
  return types;
}
