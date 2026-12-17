import type { FaultPhase, FaultPolicy, FaultTypeSpec } from "../../engine/faults";
import type { AnyModel } from "../../engine/model";
import type { RunRecord } from "../../engine/run";

/** Where a fault in the workspace comes from. */
export type FaultSource = "planned" | "scheduled" | "injected";

export type FaultRow = {
  policy: FaultPolicy;
  source: FaultSource;
  /** configured: planned, not part of this run. The rest come from the run's own record and clock. */
  phase: FaultPhase;
  /** A fault in this run that the next restart won't include. */
  droppedOnRestart?: boolean;
};

/** The fault types a learner may see: never a concealed scenario cause (ticket 103). */
export const visibleFaultTypes = (model: AnyModel): FaultTypeSpec[] =>
  (model.faultTypes ?? []).filter((type) => !type.concealed);

const endOf = (fault: FaultPolicy) => (fault.durationMs === null ? Infinity : fault.atMs + fault.durationMs);

/** A fault's phase at virtual time `nowMs`, from its own window. */
export function phaseAt(fault: FaultPolicy, nowMs: number): FaultPhase {
  if (nowMs < fault.atMs) return "scheduled";
  return nowMs < endOf(fault) ? "active" : "resolved";
}

/** Fault ids are unique across a run and its plan, and the engine normalises params, so match by id. */
const same = (a: FaultPolicy, b: FaultPolicy) => a.id === b.id;

/**
 * Every fault the workspace knows: those in the run (scheduled before it, or
 * injected during it, both from the record) and those planned for the next
 * restart that the run doesn't have. `uptoOrdinal` leaves out faults
 * injected after that event, for inspecting history.
 */
export function faultRows(record: RunRecord | undefined, planned: FaultPolicy[], nowMs: number, uptoOrdinal = Infinity): FaultRow[] {
  const rows: FaultRow[] = [];
  for (const policy of record?.faults ?? []) {
    rows.push({ policy, source: "scheduled", phase: phaseAt(policy, nowMs), droppedOnRestart: !planned.some((p) => same(p, policy)) });
  }
  for (const command of record?.commands ?? []) {
    // Inspecting history: a fault injected after the cursor wasn't there yet.
    if ("fault" in command && command.ordinal <= uptoOrdinal) rows.push({ policy: command.fault, source: "injected", phase: phaseAt(command.fault, nowMs), droppedOnRestart: true });
  }
  for (const policy of planned) {
    if (!(record?.faults ?? []).some((p) => same(p, policy))) rows.push({ policy, source: "planned", phase: "configured" });
  }
  return rows;
}

/** Faults active now on a target, in the run (never planned ones). */
export const activeOn = (rows: FaultRow[], target: string | undefined) =>
  target ? rows.filter((row) => row.policy.target === target && row.phase === "active") : [];

/** The next free id, `fault-<n>`. */
export function nextFaultId(rows: FaultRow[]): string {
  const used = rows.map((row) => /^fault-(\d+)$/.exec(row.policy.id)?.[1]).filter(Boolean).map(Number);
  return `fault-${Math.max(0, ...used) + 1}`;
}

export function faultWindow(fault: FaultPolicy): string {
  const start = `${(fault.atMs / 1000).toFixed(1)} s`;
  return fault.durationMs === null ? `from ${start} to the end` : `${start} to ${((fault.atMs + fault.durationMs) / 1000).toFixed(1)} s`;
}

export const PHASE_TEXT: Record<FaultPhase, string> = {
  configured: "Planned: applies on restart",
  scheduled: "Scheduled",
  active: "Active",
  resolved: "Resolved",
};
