import type { RunRecord } from "../run";

/**
 * A run's workload fingerprint (decision issue 372, item 4): the faults it
 * ran, scheduled or injected, and its length. Settings are left out, so two
 * runs with the same workload and different settings are a controlled
 * comparison. Fault ids are left out too: the same outage loaded twice is the
 * same workload. FNV-1a over canonical JSON, 8 hex digits. Not cryptographic.
 */
export function workloadHash(record: Pick<RunRecord, "durationMs" | "faults" | "commands">): string {
  const injected = record.commands.flatMap((command) => ("fault" in command ? [command.fault] : []));
  const faults = [...record.faults, ...injected]
    .map(({ type, target, atMs, durationMs, params }) => canonical({ type, target, atMs, durationMs, params }))
    .sort();
  const text = canonical({ durationMs: record.durationMs, faults });
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619) >>> 0;
  return hash.toString(16).padStart(8, "0");
}

/** JSON with object keys sorted, so equal values give equal text. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
