import { z } from "zod";

import type { Lab } from "../../schemas/lab";
import { RANDOM_ALGORITHM } from "../random";
import { getModel } from "../registry";
import { LAB_LIMITS } from "../scheduler";
import { ENGINE_VERSION } from "../version";
import type { RunInputs } from "../telemetry/history";
import { execute, type AssertionResult, type Execution, type Termination } from "./execute";

export const RECORD_SCHEMA_VERSION = 1;

/** Structural limits checked before the schema, so hostile nesting never reaches it. */
export const IMPORT_LIMITS = { maxDepth: 12, maxArrayLength: 20_000, maxKeys: 200 } as const;

const id = z.string().min(1).max(64);
const values = z.record(z.string().max(64), z.union([z.number(), z.string().max(200)]));
const metrics = z.record(z.string().max(64), z.number().nullable());
const fault = z
  .object({ id, type: id, target: id, atMs: z.number().int().nonnegative(), durationMs: z.number().int().positive().nullable(), params: values })
  .strict();
const command = z.union([
  z.object({ atMs: z.number().int().nonnegative(), ordinal: z.number().int().nonnegative(), controls: values }).strict(),
  z.object({ atMs: z.number().int().nonnegative(), ordinal: z.number().int().nonnegative(), fault }).strict(),
]);
const status = z.enum(["ready", "running", "completed", "cancelled", "budget-exhausted", "error"]);
const assertionResult = z
  .object({
    id,
    kind: z.enum(["safety", "liveness", "performance"]),
    outcome: z.enum(["not-evaluated", "failed", "passed", "inconclusive"]),
    detail: z.string().max(500),
    evidence: z.array(id).max(20),
    assumptions: z.array(z.string().max(500)).max(20),
  })
  .strict();

/**
 * A lab record (RECORDS.md): versioned JSON. `inputs` fix the run; `results`
 * are derived from them, and an import recomputes every one of them.
 */
export const LabRecordSchema = z
  .object({
    schemaVersion: z.number().int(),
    engineVersion: z.string().max(32),
    lab: z.object({ id, version: z.number().int().positive() }).strict(),
    model: z.object({ id, version: z.number().int().positive() }).strict(),
    randomAlgorithm: z.string().max(64),
    inputs: z
      .object({
        seed: z.number().int().nonnegative(),
        durationMs: z.number().int().positive().max(600_000),
        initialControls: values,
        faults: z.array(fault).max(LAB_LIMITS.maxNodes),
        commands: z.array(command).max(10_000),
        termination: z.object({ status, atOrdinal: z.number().int().nonnegative() }).strict(),
      })
      .strict(),
    results: z
      .object({
        status,
        processedEvents: z.number().int().nonnegative(),
        traceHash: z.string().max(16),
        finalMetrics: metrics,
        samples: z.array(z.object({ atMs: z.number().int().nonnegative(), metrics }).strict()).max(601),
        assertions: z.array(assertionResult).max(20),
      })
      .strict(),
  })
  .strict();

export type LabRecord = z.infer<typeof LabRecordSchema>;

export const inputsFromRecord = (record: LabRecord): RunInputs => ({
  model: record.model,
  seed: record.inputs.seed,
  durationMs: record.inputs.durationMs,
  initialControls: record.inputs.initialControls,
  faults: record.inputs.faults,
  commands: record.inputs.commands,
});

/** The record for a finished run: its inputs, and the results re-executing them gives. */
export function buildRecord(lab: Lab, execution: Execution, termination: Termination): LabRecord {
  const { record } = execution;
  return {
    schemaVersion: RECORD_SCHEMA_VERSION,
    engineVersion: ENGINE_VERSION,
    lab: { id: lab.id, version: lab.version },
    model: record.model,
    randomAlgorithm: record.randomAlgorithm,
    inputs: {
      seed: record.seed,
      durationMs: record.durationMs,
      initialControls: record.initialControls,
      faults: record.faults,
      commands: record.commands,
      termination,
    },
    results: {
      status: record.status,
      processedEvents: record.processedEvents,
      traceHash: record.traceHash,
      finalMetrics: execution.metrics,
      samples: execution.samples,
      assertions: execution.assertions,
    },
  };
}

export type ImportResult =
  | {
      ok: true;
      /** The record as re-executed here: results never come from the file. */
      record: LabRecord;
      /** Where the file's own results disagreed with re-execution. They were ignored. */
      mismatches: string[];
    }
  | { ok: false; error: string };

/** Depth, array and key limits, before parsing into the schema (P4-07-08). */
function structureProblem(value: unknown, depth = 0): string | null {
  if (depth > IMPORT_LIMITS.maxDepth) return `it's nested deeper than ${IMPORT_LIMITS.maxDepth} levels`;
  if (Array.isArray(value)) {
    if (value.length > IMPORT_LIMITS.maxArrayLength) return `a list has more than ${IMPORT_LIMITS.maxArrayLength} items`;
    for (const item of value) {
      const problem = structureProblem(item, depth + 1);
      if (problem) return problem;
    }
  } else if (value !== null && typeof value === "object") {
    const keys = Object.keys(value);
    if (keys.length > IMPORT_LIMITS.maxKeys) return `an object has more than ${IMPORT_LIMITS.maxKeys} fields`;
    for (const key of keys) {
      const problem = structureProblem((value as Record<string, unknown>)[key], depth + 1);
      if (problem) return problem;
    }
  }
  return null;
}

/** The results that must match, normalised for comparison: verdicts by outcome only. */
function differences(file: LabRecord["results"], fresh: LabRecord["results"]): string[] {
  const found: string[] = [];
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  if (file.status !== fresh.status) found.push(`status: the file says ${file.status}, re-execution gives ${fresh.status}`);
  if (file.processedEvents !== fresh.processedEvents) found.push(`events: the file says ${file.processedEvents}, re-execution gives ${fresh.processedEvents}`);
  if (file.traceHash !== fresh.traceHash) found.push(`trace: the file says ${file.traceHash}, re-execution gives ${fresh.traceHash}`);
  if (!same(file.finalMetrics, fresh.finalMetrics)) found.push("final readings differ from re-execution");
  if (!same(file.samples, fresh.samples)) found.push("readings over time differ from re-execution");
  for (const result of fresh.assertions) {
    const claimed = file.assertions.find((a) => a.id === result.id);
    if (!claimed) found.push(`assertion ${result.id}: missing from the file`);
    else if (claimed.outcome !== result.outcome) found.push(`assertion ${result.id}: the file says ${claimed.outcome}, re-execution gives ${result.outcome}`);
  }
  for (const claimed of file.assertions) {
    if (!fresh.assertions.some((a) => a.id === claimed.id)) found.push(`assertion ${claimed.id}: not one of this lab's assertions`);
  }
  return found;
}

/**
 * Import a record for this lab (ticket 105, P4-07-08, -09), in order: size
 * before parsing; JSON; depth, list and field limits; the schema; versions
 * and the registry; command order; then re-execute the inputs and compare.
 * Every result shown afterwards is the re-executed one: a verdict in the
 * file is never trusted. Nothing is migrated.
 */
export function importRecord(text: string, lab: Lab): ImportResult {
  const bytes = new TextEncoder().encode(text).byteLength;
  if (bytes > LAB_LIMITS.maxImportBytes) {
    return { ok: false, error: `The file is ${(bytes / 1024 / 1024).toFixed(1)} MB; the limit is ${LAB_LIMITS.maxImportBytes / 1024 / 1024} MB.` };
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "The file isn't valid JSON." };
  }
  const structure = structureProblem(json);
  if (structure) return { ok: false, error: `The file is too complex to be a lab record: ${structure}.` };

  const parsed = LabRecordSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: `The file isn't a lab record: ${issue.path.join(".") || "the top level"}: ${issue.message}.` };
  }
  const record = parsed.data;

  if (record.schemaVersion !== RECORD_SCHEMA_VERSION) {
    return { ok: false, error: `The record uses format version ${record.schemaVersion}; this lab reads version ${RECORD_SCHEMA_VERSION}. Records aren't converted between versions.` };
  }
  if (record.engineVersion !== ENGINE_VERSION) {
    return { ok: false, error: `The record comes from engine ${record.engineVersion}; this is engine ${ENGINE_VERSION}, which could run it differently. It isn't converted.` };
  }
  if (record.lab.id !== lab.id) return { ok: false, error: `The record is from another lab (${record.lab.id}), not ${lab.id}.` };
  if (record.lab.version !== lab.version) {
    return { ok: false, error: `The record is from version ${record.lab.version} of this lab; this is version ${lab.version}.` };
  }
  if (record.randomAlgorithm !== RANDOM_ALGORITHM) return { ok: false, error: `The record uses random numbers from ${record.randomAlgorithm}; this engine uses ${RANDOM_ALGORITHM}.` };
  try {
    getModel(record.model.id, record.model.version);
  } catch {
    return { ok: false, error: `The record's model, ${record.model.id}@${record.model.version}, isn't registered here.` };
  }
  if (record.model.id !== lab.model.id || record.model.version !== lab.model.version) {
    return { ok: false, error: `The record runs ${record.model.id}@${record.model.version}; this lab runs ${lab.model.id}@${lab.model.version}.` };
  }

  const { commands, termination } = record.inputs;
  for (let index = 1; index < commands.length; index++) {
    if (commands[index].ordinal < commands[index - 1].ordinal || commands[index].atMs < commands[index - 1].atMs) {
      return { ok: false, error: `Command ${index + 1} comes before command ${index}: commands must be in the order they were applied.` };
    }
  }
  if (!["completed", "cancelled", "budget-exhausted", "error"].includes(termination.status)) {
    return { ok: false, error: `The record's run didn't end (${termination.status}); only finished runs can be imported.` };
  }

  let fresh: Execution;
  try {
    fresh = execute(inputsFromRecord(record), termination, lab.assertions);
  } catch (error) {
    return { ok: false, error: `The record's inputs can't be replayed: ${(error as Error).message}.` };
  }
  const rebuilt = buildRecord(lab, fresh, termination);
  return { ok: true, record: rebuilt, mismatches: differences(record.results, rebuilt.results) };
}

export function exportRecord(record: LabRecord): string {
  return JSON.stringify(record, null, 2);
}

export type { AssertionResult };
