import { createLedger, LedgerSchema, type Ledger } from "./ledger-schema";

/**
 * Ledger persistence (ADR 0003 §7). Kept apart from the progress key so a
 * ledger problem can never put progress saves at risk.
 */

export const LEDGER_STORAGE_KEY = "faultline-frontier:bounty-ledger:v1";
export const LEDGER_BACKUP_KEY = `${LEDGER_STORAGE_KEY}:backup`;

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** A uint32 from the platform CSPRNG, generated once per ledger. */
export function generateLearnerSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

export type LoadResult =
  | { status: "empty" }
  | { status: "ok"; ledger: Ledger }
  /** Unreadable or unknown data was moved to the backup key; the ledger restarts. */
  | { status: "recovered" };

function parse(raw: string): Ledger | null {
  try {
    const result = LedgerSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/**
 * Read the ledger without writing anything (no backup, no seed). For
 * read-only views such as the trail's teaser, which must not assign.
 */
export function peekLedger(storage: StorageLike): Ledger | null {
  try {
    const raw = storage.getItem(LEDGER_STORAGE_KEY);
    return raw === null ? null : parse(raw);
  } catch {
    return null;
  }
}

/** Read the ledger. Corrupt data is copied to the backup key and cleared. */
export function loadLedger(storage: StorageLike): LoadResult {
  const raw = storage.getItem(LEDGER_STORAGE_KEY);
  if (raw === null) return { status: "empty" };
  const ledger = parse(raw);
  if (ledger) return { status: "ok", ledger };
  try {
    storage.setItem(LEDGER_BACKUP_KEY, raw);
  } finally {
    storage.removeItem(LEDGER_STORAGE_KEY);
  }
  return { status: "recovered" };
}

export type UpdateResult<T> = { ledger: Ledger; value: T; recovered: boolean; saved: boolean };

const MAX_ATTEMPTS = 3;

/**
 * Read-modify-write that converges across tabs. The update always starts
 * from what is in storage now, never from a copy held in memory, so a day
 * another tab already assigned is adopted rather than replaced. Before
 * writing, storage is compared with what was read; if another tab wrote in
 * between, the update is re-run on the new value.
 */
export function updateLedger<T>(
  storage: StorageLike,
  update: (ledger: Ledger) => { ledger: Ledger; value: T },
  makeSeed: () => number = generateLearnerSeed
): UpdateResult<T> {
  let recovered = false;
  for (let attempt = 1; ; attempt++) {
    const loaded = loadLedger(storage);
    if (loaded.status === "recovered") recovered = true;
    const before = storage.getItem(LEDGER_STORAGE_KEY);
    const current = loaded.status === "ok" ? loaded.ledger : createLedger(makeSeed());
    const { ledger, value } = update(current);
    const serialized = JSON.stringify(LedgerSchema.parse(ledger));

    if (serialized === before) return { ledger, value, recovered, saved: true };
    if (storage.getItem(LEDGER_STORAGE_KEY) !== before && attempt < MAX_ATTEMPTS) continue;
    try {
      storage.setItem(LEDGER_STORAGE_KEY, serialized);
      return { ledger, value, recovered, saved: true };
    } catch {
      // Quota or privacy mode: the caller still gets today's pick, unsaved.
      return { ledger, value, recovered, saved: false };
    }
  }
}

/** Clear history and start again with a new seed (the confirmed "Reset" action). */
export function resetLedger(storage: StorageLike, makeSeed: () => number = generateLearnerSeed): Ledger {
  const ledger = createLedger(makeSeed());
  storage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(ledger));
  return ledger;
}

/** The export file: the stored record itself, the shape Phase 5 imports. */
export function exportLedger(ledger: Ledger): { filename: string; json: string } {
  return {
    filename: "faultline-frontier-bounty-ledger-v1.json",
    json: `${JSON.stringify(LedgerSchema.parse(ledger), null, 2)}\n`,
  };
}
