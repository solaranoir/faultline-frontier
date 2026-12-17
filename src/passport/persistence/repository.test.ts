import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { AwardSchema, emptyLedger, LEDGER_SCHEMA_VERSION, recordAward, type Ledger } from "./ledger";
import { createLedgerRepository, LEDGER_BUDGET_BYTES, parseLedger, PASSPORT_STORAGE_KEY, type LedgerFormat, type Migrations } from "./repository";

/** A Storage double: shared between "tabs", with an optional quota and failure switches. */
class FakeStorage implements Storage {
  data = new Map<string, string>();
  quotaBytes = Infinity;
  failGet = false;
  failSet: "quota" | "security" | null = null;
  writes = 0;
  get length() {
    return this.data.size;
  }
  key(index: number) {
    return [...this.data.keys()][index] ?? null;
  }
  getItem(key: string) {
    if (this.failGet) throw new DOMException("denied", "SecurityError");
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    if (this.failSet === "security") throw new DOMException("denied", "SecurityError");
    if (this.failSet === "quota" || value.length > this.quotaBytes) throw new DOMException("full", "QuotaExceededError");
    this.writes++;
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  clear() {
    this.data.clear();
  }
}

const T = "2027-03-01T00:00:00.000Z";
const award = (definitionId: string) => ({ kind: "qualification" as const, definitionId, version: 1, snapshot: { rules: {}, relies: [] }, digest: "f".repeat(64), recordedAt: T, evidenceIds: [], origin: "native" as const });
const withAward = (definitionId: string) => (ledger: Ledger) => recordAward(ledger, award(definitionId));
const stored = (storage: FakeStorage) => JSON.parse(storage.data.get(PASSPORT_STORAGE_KEY)!) as Ledger;

describe("ledger repository (P6-04-09, -10)", () => {
  it("starts empty and durable, and commits atomically with a revision bump", () => {
    const storage = new FakeStorage();
    const repo = createLedgerRepository({ storage, events: undefined });
    expect(repo.mode()).toEqual({ kind: "durable" });
    expect(repo.read()).toEqual(emptyLedger());
    const result = repo.commit(0, withAward("Q-BR-001"));
    expect(result.ok).toBe(true);
    expect(stored(storage).revision).toBe(1);
    expect(stored(storage).awards.map((a) => a.id)).toEqual(["Q-BR-001@1"]);
    expect(storage.writes).toBe(1);
  });

  it("refuses an update that breaks the schema, writing nothing", () => {
    const storage = new FakeStorage();
    const repo = createLedgerRepository({ storage, events: undefined });
    const result = repo.commit(0, (ledger) => ({ ...ledger, awards: [{ ...ledger.awards[0], id: "x" } as never] }));
    expect(result).toMatchObject({ ok: false, reason: "invalid" });
    expect(storage.writes).toBe(0);
  });

  it(`refuses a ledger over its ${LEDGER_BUDGET_BYTES / 1024} KB budget`, () => {
    const storage = new FakeStorage();
    const repo = createLedgerRepository({ storage, events: undefined });
    const big = (ledger: Ledger): Ledger => ({
      ...ledger,
      reflections: Array.from({ length: 60 }, (_, n) => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, text: "x".repeat(20_000), createdAt: T })),
    });
    expect(repo.commit(0, big)).toMatchObject({ ok: false, reason: "budget" });
    expect(storage.writes).toBe(0);
  });
});

describe("quota and volatile mode (P6-04-14)", () => {
  it("rolls back a commit that hits the quota: the stored ledger is unchanged", () => {
    const storage = new FakeStorage();
    const repo = createLedgerRepository({ storage, events: undefined });
    repo.commit(0, withAward("Q-BR-001"));
    const before = storage.data.get(PASSPORT_STORAGE_KEY);
    storage.failSet = "quota";
    expect(repo.commit(1, withAward("Q-PF-001"))).toMatchObject({ ok: false, reason: "quota" });
    expect(storage.data.get(PASSPORT_STORAGE_KEY)).toBe(before);
    expect(repo.read().awards.map((a) => a.id)).toEqual(["Q-BR-001@1"]);
    expect(repo.mode()).toEqual({ kind: "durable" });
  });

  it("falls back to a labelled volatile mode when storage can't be read", () => {
    const storage = new FakeStorage();
    storage.failGet = true;
    const repo = createLedgerRepository({ storage, events: undefined });
    expect(repo.mode()).toEqual({ kind: "volatile", reason: "storage-unavailable" });
    expect(repo.commit(0, withAward("Q-BR-001")).ok).toBe(true);
    expect(repo.read().awards).toHaveLength(1);
    expect(storage.writes).toBe(0);
  });

  it("falls back to volatile mode when storage refuses every write, and when there is no storage", () => {
    const storage = new FakeStorage();
    storage.failSet = "security";
    const repo = createLedgerRepository({ storage, events: undefined });
    expect(repo.commit(0, withAward("Q-BR-001")).ok).toBe(true);
    expect(repo.mode()).toEqual({ kind: "volatile", reason: "storage-unavailable" });
    expect(createLedgerRepository({ storage: null, events: undefined }).mode().kind).toBe("volatile");
  });
});

describe("multi-tab safety", () => {
  it("refuses a commit from a tab that read an older revision", () => {
    const storage = new FakeStorage();
    const tabA = createLedgerRepository({ storage, events: undefined });
    const tabB = createLedgerRepository({ storage, events: undefined });
    const seenByA = tabA.read().revision;
    const seenByB = tabB.read().revision;
    expect(tabA.commit(seenByA, withAward("Q-BR-001")).ok).toBe(true);
    const late = tabB.commit(seenByB, withAward("Q-BR-001"));
    expect(late).toMatchObject({ ok: false, reason: "stale" });
    // Retrying on what's stored now records nothing twice.
    expect(tabB.commit(late.ledger.revision, withAward("Q-BR-001")).ok).toBe(true);
    expect(stored(storage).awards).toHaveLength(1);
    expect(stored(storage).revision).toBe(2);
  });

  it("hears another tab's change to the ledger, and ignores other keys", () => {
    const target = new EventTarget();
    const repo = createLedgerRepository({ storage: new FakeStorage(), events: target as never });
    const listener = vi.fn();
    const unsubscribe = repo.subscribe(listener);
    const fire = (key: string | null) => {
      const event = new Event("storage") as Event & { key: string | null };
      event.key = key;
      target.dispatchEvent(event);
    };
    fire("faultline-frontier:progress:v1");
    fire(PASSPORT_STORAGE_KEY);
    fire(null);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    fire(PASSPORT_STORAGE_KEY);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe("migration (P6-04-11)", () => {
  it("leaves a newer version untouched and read-only", () => {
    const storage = new FakeStorage();
    const newer = JSON.stringify({ ...emptyLedger(), schemaVersion: LEDGER_SCHEMA_VERSION + 1, extra: true });
    storage.data.set(PASSPORT_STORAGE_KEY, newer);
    const repo = createLedgerRepository({ storage, events: undefined });
    expect(repo.mode()).toEqual({ kind: "read-only", reason: "newer-version" });
    expect(repo.commit(0, withAward("Q-BR-001"))).toMatchObject({ ok: false, reason: "read-only" });
    expect(storage.data.get(PASSPORT_STORAGE_KEY)).toBe(newer);
    expect(storage.writes).toBe(0);
  });

  it("leaves an unreadable ledger untouched until an explicit reset, which returns a backup", () => {
    const storage = new FakeStorage();
    storage.data.set(PASSPORT_STORAGE_KEY, "{not json");
    const repo = createLedgerRepository({ storage, events: undefined });
    expect(repo.mode()).toEqual({ kind: "read-only", reason: "unreadable" });
    expect(repo.reset()).toEqual({ ok: true, backup: "{not json" });
    expect(repo.mode()).toEqual({ kind: "durable" });
    expect(repo.commit(0, withAward("Q-BR-001")).ok).toBe(true);
  });

  /** A pretend version 3, whose ledgers carry a `notes` count, migrated from version 1 by its own steps. */
  const V3 = z
    .object({
      schemaVersion: z.literal(3),
      revision: z.number().int().nonnegative(),
      awards: z.array(AwardSchema),
      reflections: z.array(z.never()),
      suppressions: z.array(z.never()),
      notes: z.number(),
    })
    .strict() as unknown as z.ZodType<Ledger>;
  const v3 = (migrations: Migrations): LedgerFormat => ({ version: 3, schema: V3, migrations });
  const steps: Migrations = { 1: (ledger) => ({ ...ledger, notes: 0 }), 2: (ledger) => ({ ...ledger, notes: (ledger.notes as number) + 1 }) };
  /** A ledger as version 1 stored it, before the imported lists (issue 119). */
  const asV2: Partial<Ledger> = { ...recordAward(emptyLedger(), award("Q-BR-001")) };
  delete asV2.imported;
  delete asV2.importedAwards;
  const v1 = JSON.stringify({ ...asV2, schemaVersion: 1 });

  it("upgrades a version 1 ledger to version 2 with empty imported lists (issue 119)", () => {
    const storage = new FakeStorage();
    storage.data.set(PASSPORT_STORAGE_KEY, v1);
    const repo = createLedgerRepository({ storage, events: undefined });
    expect(repo.mode()).toEqual({ kind: "durable" });
    expect(repo.read()).toMatchObject({ schemaVersion: 2, awards: [{ id: "Q-BR-001@1" }], imported: [], importedAwards: [] });
    expect(stored(storage)).toMatchObject({ schemaVersion: 2, imported: [] });
  });

  it("migrates an older version step by step, keeps its records, and writes it back once", () => {
    const storage = new FakeStorage();
    storage.data.set(PASSPORT_STORAGE_KEY, v1);
    const repo = createLedgerRepository({ storage, format: v3(steps), events: undefined });
    expect(repo.mode()).toEqual({ kind: "durable" });
    expect(repo.read()).toMatchObject({ schemaVersion: 3, notes: 1, awards: [{ id: "Q-BR-001@1" }] });
    expect(stored(storage)).toMatchObject({ schemaVersion: 3, notes: 1 });
    repo.read();
    expect(storage.writes).toBe(1);
  });

  it("aborts without writing when a migration step is missing or throws", () => {
    const missing: Migrations = { 1: steps[1] };
    const throwing: Migrations = { ...steps, 2: () => { throw new Error("bad step"); } };
    for (const migrations of [missing, throwing]) {
      const storage = new FakeStorage();
      storage.data.set(PASSPORT_STORAGE_KEY, v1);
      const repo = createLedgerRepository({ storage, format: v3(migrations), events: undefined });
      expect(repo.mode()).toEqual({ kind: "read-only", reason: "unreadable" });
      expect(repo.commit(0, withAward("Q-PF-001"))).toMatchObject({ ok: false, reason: "read-only" });
      expect(storage.data.get(PASSPORT_STORAGE_KEY)).toBe(v1);
      expect(storage.writes).toBe(0);
    }
  });

  it("treats a ledger with no valid version or a broken record as unreadable", () => {
    expect(parseLedger(JSON.stringify({ schemaVersion: 0 })).mode).toEqual({ kind: "read-only", reason: "unreadable" });
    expect(parseLedger(JSON.stringify([1])).mode).toEqual({ kind: "read-only", reason: "unreadable" });
    expect(parseLedger(JSON.stringify({ ...emptyLedger(), awards: "nope" })).mode).toEqual({ kind: "read-only", reason: "unreadable" });
  });

  it("keeps a migrated ledger in memory when writing it back fails, and writes it on the next commit", () => {
    const storage = new FakeStorage();
    storage.data.set(PASSPORT_STORAGE_KEY, v1);
    storage.failSet = "quota";
    const repo = createLedgerRepository({ storage, format: v3(steps), events: undefined });
    expect(repo.read()).toMatchObject({ schemaVersion: 3, notes: 1 });
    expect(storage.data.get(PASSPORT_STORAGE_KEY)).toBe(v1);
    storage.failSet = null;
    expect(repo.commit(0, withAward("Q-PF-001")).ok).toBe(true);
    expect(stored(storage)).toMatchObject({ schemaVersion: 3, notes: 1, revision: 1 });
    expect(stored(storage).awards.map((a) => a.id)).toEqual(["Q-BR-001@1", "Q-PF-001@1"]);
  });
});

describe("reset (P6-04-13)", () => {
  it("clears the ledger, returning what was stored", () => {
    const storage = new FakeStorage();
    const repo = createLedgerRepository({ storage, events: undefined });
    repo.commit(0, withAward("Q-BR-001"));
    const before = storage.data.get(PASSPORT_STORAGE_KEY);
    expect(repo.reset()).toEqual({ ok: true, backup: before });
    expect(storage.data.has(PASSPORT_STORAGE_KEY)).toBe(false);
    expect(repo.read()).toEqual(emptyLedger());
  });

  it("never touches saved progress", () => {
    const storage = new FakeStorage();
    storage.data.set("faultline-frontier:progress:v1", "{\"version\":1,\"lessons\":{}}");
    const repo = createLedgerRepository({ storage, events: undefined });
    repo.commit(0, withAward("Q-BR-001"));
    repo.reset();
    expect(storage.data.get("faultline-frontier:progress:v1")).toBe("{\"version\":1,\"lessons\":{}}");
  });
});
