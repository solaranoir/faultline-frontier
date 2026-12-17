import type { z } from "zod";

import { emptyLedger, LEDGER_SCHEMA_VERSION, LedgerSchema, type Ledger } from "./ledger";

/**
 * The ledger's repository (P6-04-09 to -14). One `localStorage` key
 * (decision issue 365, item 3), not IndexedDB: the passport stores only
 * awards, reflections and tombstones, tens of records, not 10,000.
 *
 * - Atomic: a commit writes the whole ledger with one `setItem`, so it lands
 *   completely or not at all. A failed write leaves the stored ledger as it was.
 * - Multi-tab: every commit names the revision it read, and is refused if
 *   another tab has committed since (compare-and-swap). The ledger's unique
 *   award key then keeps two tabs from recording one award twice.
 * - Migration: an older schema version is migrated step by step and written
 *   back; a newer or unreadable one is never overwritten. The repository
 *   turns read-only and only an explicit reset (which returns a backup) clears it.
 * - Storage failure: when storage can't be used at all, the ledger lives in
 *   memory, labelled volatile, and makes no durable claim.
 */

export const PASSPORT_STORAGE_KEY = "faultline-frontier:passport:v1";

/** The ledger's own size budget (decision issue 365, item 3; raised for imports by decision issue 383, item 1). */
export const LEDGER_BUDGET_BYTES = 1024 * 1024;

export type LedgerMode =
  | { kind: "durable" }
  /** Storage can't be used: nothing survives a reload. */
  | { kind: "volatile"; reason: "storage-unavailable" }
  /** The stored ledger can't be read safely, so it is left untouched. */
  | { kind: "read-only"; reason: "newer-version" | "unreadable" };

export type CommitFailure = "stale" | "read-only" | "quota" | "budget" | "invalid";

export type CommitResult = { ok: true; ledger: Ledger } | { ok: false; reason: CommitFailure; ledger: Ledger };

/** Upgrades a stored ledger from version `n` to `n + 1`, by `n`. */
export type Migrations = Readonly<Record<number, (ledger: Record<string, unknown>) => Record<string, unknown>>>;

export const MIGRATIONS: Migrations = {
  // Schema 2 (issue 119): lists for imported evidence and imported awards.
  1: (ledger) => ({ ...ledger, imported: [], importedAwards: [] }),
};

/** The stored format: its current version and schema. Tests pass a later one to exercise migration. */
export type LedgerFormat = { version: number; schema: z.ZodType<Ledger>; migrations: Migrations };

export const LEDGER_FORMAT: LedgerFormat = { version: LEDGER_SCHEMA_VERSION, schema: LedgerSchema, migrations: MIGRATIONS };

export interface LedgerRepository {
  read(): Ledger;
  mode(): LedgerMode;
  /** Applies a pure update to the ledger at `expectedRevision`, and bumps the revision. */
  commit(expectedRevision: number, update: (ledger: Ledger) => Ledger): CommitResult;
  /** Clears the ledger, even a read-only one. Returns what was stored, so it can be saved first. */
  reset(): { ok: boolean; backup: string | null };
  /** Called when another tab changes the ledger. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

type Loaded = { ledger: Ledger; mode: LedgerMode; migrated?: string };

const isQuota = (error: unknown) =>
  error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED");

/** Parses and, if it's older, migrates a stored ledger. Never throws. */
export function parseLedger(raw: string, { version: current, schema, migrations }: LedgerFormat = LEDGER_FORMAT): Loaded {
  const readOnly = (reason: "newer-version" | "unreadable"): Loaded => ({ ledger: emptyLedger(), mode: { kind: "read-only", reason } });
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return readOnly("unreadable");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return readOnly("unreadable");
  let record = value as Record<string, unknown>;
  const version = record.schemaVersion;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) return readOnly("unreadable");
  if (version > current) return readOnly("newer-version");
  for (let step = version; step < current; step++) {
    const migrate = migrations[step];
    if (!migrate) return readOnly("unreadable");
    try {
      record = { ...migrate(record), schemaVersion: step + 1 };
    } catch {
      return readOnly("unreadable");
    }
  }
  const parsed = schema.safeParse(record);
  if (!parsed.success) return readOnly("unreadable");
  return { ledger: parsed.data, mode: { kind: "durable" }, ...(version < current ? { migrated: JSON.stringify(parsed.data) } : {}) };
}

function defaultStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function createLedgerRepository({
  storage = defaultStorage(),
  format = LEDGER_FORMAT,
  events = typeof window === "undefined" ? undefined : window,
}: { storage?: Storage | null; format?: LedgerFormat; events?: Pick<Window, "addEventListener" | "removeEventListener"> } = {}): LedgerRepository {
  let volatile: Ledger | null = storage ? null : emptyLedger();
  let cache: { raw: string | null; loaded: Loaded } | null = null;

  const load = (): Loaded => {
    if (volatile) return { ledger: volatile, mode: { kind: "volatile", reason: "storage-unavailable" } };
    let raw: string | null;
    try {
      raw = storage!.getItem(PASSPORT_STORAGE_KEY);
    } catch {
      volatile = emptyLedger();
      return load();
    }
    if (cache && cache.raw === raw) return cache.loaded;
    const loaded: Loaded = raw === null ? { ledger: emptyLedger(), mode: { kind: "durable" } } : parseLedger(raw, format);
    if (loaded.migrated !== undefined) {
      // The upgrade is written back in one step; if that fails, the next commit writes it.
      try {
        storage!.setItem(PASSPORT_STORAGE_KEY, loaded.migrated);
        raw = loaded.migrated;
      } catch {
        // Keep the migrated copy in memory.
      }
    }
    cache = { raw, loaded };
    return loaded;
  };

  return {
    read: () => load().ledger,
    mode: () => load().mode,

    commit(expectedRevision, update) {
      const { ledger: current, mode } = load();
      if (mode.kind === "read-only") return { ok: false, reason: "read-only", ledger: current };
      if (current.revision !== expectedRevision) return { ok: false, reason: "stale", ledger: current };
      const parsed = format.schema.safeParse({ ...update(current), revision: current.revision + 1 });
      if (!parsed.success) return { ok: false, reason: "invalid", ledger: current };
      const next = parsed.data;
      const text = JSON.stringify(next);
      if (new TextEncoder().encode(text).length > LEDGER_BUDGET_BYTES) return { ok: false, reason: "budget", ledger: current };
      if (volatile) {
        volatile = next;
        return { ok: true, ledger: next };
      }
      try {
        storage!.setItem(PASSPORT_STORAGE_KEY, text);
      } catch (error) {
        if (isQuota(error)) return { ok: false, reason: "quota", ledger: current };
        // Storage refuses writes altogether: carry on in memory, labelled volatile.
        volatile = next;
        return { ok: true, ledger: next };
      }
      cache = { raw: text, loaded: { ledger: next, mode: { kind: "durable" } } };
      return { ok: true, ledger: next };
    },

    reset() {
      if (volatile) {
        const backup = JSON.stringify(volatile);
        volatile = emptyLedger();
        return { ok: true, backup };
      }
      let backup: string | null = null;
      try {
        backup = storage!.getItem(PASSPORT_STORAGE_KEY);
        storage!.removeItem(PASSPORT_STORAGE_KEY);
      } catch {
        return { ok: false, backup };
      }
      cache = null;
      return { ok: true, backup };
    },

    subscribe(listener) {
      if (!events) return () => {};
      const onStorage = (event: Event) => {
        const key = (event as StorageEvent).key;
        // A null key means another tab cleared all storage.
        if (key === PASSPORT_STORAGE_KEY || key === null) listener();
      };
      events.addEventListener("storage", onStorage);
      return () => events.removeEventListener("storage", onStorage);
    },
  };
}
