import { z } from "zod";

import type { StorageLike } from "../bounties/ledger-storage";

/**
 * This device's sync key and bookkeeping, apart from progress so turning
 * sync off never touches progress. `pushed` holds fingerprints of records the
 * server has acknowledged, so only changed records are sent.
 */
export const SYNC_STORAGE_KEY = "faultline-frontier:sync:v1";

const SyncStateSchema = z.object({
  version: z.literal(1),
  learnerId: z.string().uuid(),
  secret: z.string().regex(/^[A-Z2-7]{26}$/),
  cursor: z.number().int().nonnegative(),
  lastSyncedAt: z.string().datetime().optional(),
  pushed: z.array(z.string()),
});
export type SyncState = z.infer<typeof SyncStateSchema>;

export function loadSyncState(storage: StorageLike): SyncState | null {
  try {
    const raw = storage.getItem(SYNC_STORAGE_KEY);
    if (!raw) return null;
    const parsed = SyncStateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function saveSyncState(storage: StorageLike, state: SyncState | null): void {
  try {
    if (state) storage.setItem(SYNC_STORAGE_KEY, JSON.stringify(state));
    else storage.removeItem(SYNC_STORAGE_KEY);
  } catch {
    // Quota or privacy mode: sync carries on from memory this session.
  }
}

export const newSyncState = (learnerId: string, secret: string): SyncState => ({
  version: 1,
  learnerId,
  secret,
  cursor: 0,
  pushed: [],
});
