import { describe, expect, it } from "vitest";

import { BOUNTY_CATALOG_VERSION, bounties } from "../content/bounties";
import { EMPTY_PROGRESS } from "../progress/progress-schema";
import { ensureToday, type Today } from "./ledger";
import { createLedger, LedgerSchema, type Ledger } from "./ledger-schema";
import {
  exportLedger,
  generateLearnerSeed,
  LEDGER_BACKUP_KEY,
  LEDGER_STORAGE_KEY,
  loadLedger,
  resetLedger,
  updateLedger,
  type StorageLike,
} from "./ledger-storage";

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, String(value)),
    removeItem: (key) => void data.delete(key),
  };
}

const ensureAt =
  (iso: string) =>
  (ledger: Ledger): { ledger: Ledger; value: Today } => {
    const result = ensureToday(ledger, {
      now: new Date(iso),
      timeZone: "America/New_York",
      bounties,
      catalogVersion: BOUNTY_CATALOG_VERSION,
      progress: { ...EMPTY_PROGRESS, lessons: {} },
    });
    return { ledger: result.ledger, value: result.today };
  };

describe("ledger storage", () => {
  it("generates a uint32 learner seed", () => {
    const seed = generateLearnerSeed();
    expect(Number.isInteger(seed)).toBe(true);
    expect(seed).toBeGreaterThanOrEqual(0);
    expect(seed).toBeLessThanOrEqual(0xffffffff);
  });

  it("creates the ledger once, persists the assignment before returning it, and keeps the seed", () => {
    const storage = memoryStorage();
    const first = updateLedger(storage, ensureAt("2027-03-10T09:00:00-05:00"), () => 7);
    expect(first.saved).toBe(true);
    const stored = loadLedger(storage);
    expect(stored).toEqual({ status: "ok", ledger: first.ledger });
    expect(first.ledger.learnerSeed).toBe(7);

    const later = updateLedger(storage, ensureAt("2027-03-11T09:00:00-05:00"), () => 99);
    expect(later.ledger.learnerSeed).toBe(7);
    expect(later.ledger.assignments).toHaveLength(2);
  });

  it("converges when two tabs create the same day's assignment", () => {
    const storage = memoryStorage();
    // Tab A and tab B each start with no ledger in memory and different seeds.
    const tabA = updateLedger(storage, ensureAt("2027-03-10T09:00:00-05:00"), () => 1);
    const tabB = updateLedger(storage, ensureAt("2027-03-10T09:00:05-05:00"), () => 2);
    expect(tabB.ledger).toEqual(tabA.ledger);
    expect(tabB.value).toEqual({ ...tabA.value, created: false });
  });

  it("re-runs the update when another tab writes in between", () => {
    const storage = memoryStorage();
    const other = updateLedger(memoryStorage(), ensureAt("2027-03-10T09:00:00-05:00"), () => 1).ledger;
    let calls = 0;
    const result = updateLedger(
      storage,
      (ledger) => {
        calls++;
        // The first time, another tab writes its ledger while this one computes.
        if (calls === 1) storage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(other));
        return ensureAt("2027-03-10T09:00:05-05:00")(ledger);
      },
      () => 2
    );
    expect(calls).toBe(2);
    expect(result.ledger).toEqual(other);
    expect(JSON.parse(storage.getItem(LEDGER_STORAGE_KEY)!)).toEqual(other);
  });

  it.each([
    ["unparseable JSON", "{not json"],
    ["an unknown version", JSON.stringify({ ...createLedger(3), version: 2 })],
    ["a schema violation", JSON.stringify({ ...createLedger(3), learnerSeed: -1 })],
    ["duplicate dates", (() => {
      const ledger = updateLedger(memoryStorage(), ensureAt("2027-03-10T09:00:00-05:00"), () => 3).ledger;
      return JSON.stringify({ ...ledger, assignments: [...ledger.assignments, ...ledger.assignments] });
    })()],
  ])("backs up %s, restarts the ledger and reports it", (_label, raw) => {
    const storage = memoryStorage({ [LEDGER_STORAGE_KEY]: raw });
    const result = updateLedger(storage, ensureAt("2027-03-10T09:00:00-05:00"), () => 11);
    expect(result.recovered).toBe(true);
    expect(storage.getItem(LEDGER_BACKUP_KEY)).toBe(raw);
    expect(result.ledger.learnerSeed).toBe(11);
    expect(result.ledger.assignments).toHaveLength(1);
    expect(loadLedger(storage).status).toBe("ok");
  });

  it("reports an unsaved write instead of throwing when storage is full", () => {
    const storage = memoryStorage();
    storage.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    const result = updateLedger(storage, ensureAt("2027-03-10T09:00:00-05:00"), () => 1);
    expect(result.saved).toBe(false);
    expect(result.value.kind).toBe("assigned");
  });

  it("reset clears history and generates a new seed", () => {
    const storage = memoryStorage();
    updateLedger(storage, ensureAt("2027-03-10T09:00:00-05:00"), () => 1);
    const fresh = resetLedger(storage, () => 2);
    expect(fresh).toEqual(createLedger(2));
    expect(loadLedger(storage)).toEqual({ status: "ok", ledger: createLedger(2) });
  });

  it("exports the stored record in the shape Phase 5 imports", () => {
    const { ledger } = updateLedger(memoryStorage(), ensureAt("2027-03-10T09:00:00-05:00"), () => 5);
    const file = exportLedger(ledger);
    expect(file.filename).toMatch(/\.json$/);
    expect(LedgerSchema.parse(JSON.parse(file.json))).toEqual(ledger);
    expect(Object.keys(JSON.parse(file.json))).toEqual(["version", "learnerSeed", "algorithm", "assignments", "archived"]);
  });
});
