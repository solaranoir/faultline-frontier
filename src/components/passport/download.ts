import type { EvidenceRecord } from "../../passport/evidence";
import type { Ledger } from "../../passport/persistence/ledger";
import { buildExport, exportJson } from "../../passport/portability/envelope";

/** Saves text as a file through the browser's download. */
export function downloadText(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** A date for file names: 2027-03-01. */
export const fileDate = (iso: string) => iso.slice(0, 10);

/**
 * A backup before a deletion or reset (PERSISTENCE: "export backup before
 * destructive changes"): everything, reflections and details included, in a
 * file the import accepts. No name is written.
 */
export function downloadBackup(records: readonly EvidenceRecord[], ledger: Ledger) {
  const now = new Date().toISOString();
  const envelope = buildExport(records, ledger, { reflections: true, details: true, name: "" }, now);
  downloadText(`faultline-frontier-passport-backup-${fileDate(now)}.json`, exportJson(envelope), "application/json");
}
