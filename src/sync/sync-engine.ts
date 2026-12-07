import type { Ledger } from "../bounties/ledger-schema";
import type { Progress } from "../progress/progress-schema";
import { batches, type LogClient } from "./log-client";
import { applyToLedger, applyToProgress, fingerprint, recordsFrom, validRecords, withIds, type SyncRecord } from "./records";
import type { SyncState } from "./sync-state";

/**
 * One sync round (ADR 0004 §7): pull what's new, fold it in, push what the
 * server hasn't acknowledged. Every step is idempotent, and state is saved
 * after each one, so a round cut off anywhere loses nothing and duplicates
 * nothing: the next round repeats only what didn't finish.
 */
export type SyncDeps = {
  client: LogClient;
  getProgress: () => Progress;
  /** Applies an update to progress as React state (the provider's updater). */
  updateProgress: (update: (progress: Progress) => Progress) => void;
  /** Read-modify-write of the bounty history; null when there's none yet. */
  updateLedger: (update: (ledger: Ledger) => Ledger) => Ledger | null;
  getLedger: () => Ledger | null;
  loadState: () => SyncState | null;
  saveState: (state: SyncState) => void;
  now: () => Date;
};

export type SyncSummary = { pulled: number; pushed: number; skipped: number };

export async function syncOnce(deps: SyncDeps): Promise<SyncSummary> {
  let state = deps.loadState();
  if (!state) return { pulled: 0, pushed: 0, skipped: 0 };
  const { learnerId, secret } = state;

  // Older attempts get IDs first, so they're stored with the IDs they're pushed under.
  deps.updateProgress(withIds);

  // Pull.
  const pulled: SyncRecord[] = [];
  let skipped = 0;
  for (let since = state.cursor, more = true; more; ) {
    const page = await deps.client.changes(learnerId, secret, since);
    const valid = validRecords(page.records);
    pulled.push(...valid.records);
    skipped += valid.skipped;
    since = page.cursor;
    more = page.more && page.records.length > 0;
    if (!more) state = { ...state, cursor: since };
  }
  if (pulled.length) {
    deps.updateProgress((progress) => applyToProgress(withIds(progress), pulled));
    if (pulled.some((r) => r.kind === "bounty-assignment" || r.kind === "bounty-seed"))
      deps.updateLedger((ledger) => applyToLedger(ledger, pulled));
  }
  const known = new Set([...state.pushed, ...pulled.map(fingerprint)]);
  state = { ...state, pushed: [...known] };
  deps.saveState(state);

  // Push. Computed from the merged history, which is what React state now holds.
  const progress = applyToProgress(withIds(deps.getProgress()), pulled);
  const records = recordsFrom(progress, deps.getLedger());
  const current = new Map(records.map((r) => [fingerprint(r), r]));
  const dirty = [...current].filter(([print]) => !known.has(print));
  let pushed = 0;
  for (const batch of batches(dirty.map(([, r]) => r))) {
    await deps.client.push(learnerId, secret, batch);
    for (const record of batch) known.add(fingerprint(record));
    pushed += batch.length;
    deps.saveState({ ...state, pushed: [...known] });
  }

  // Keep only fingerprints of records that still exist, so the list never outgrows the history.
  deps.saveState({
    ...state,
    pushed: [...current.keys()].filter((print) => known.has(print)),
    lastSyncedAt: deps.now().toISOString(),
  });
  return { pulled: pulled.length, pushed, skipped };
}
