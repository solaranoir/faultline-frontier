import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ProgressProvider } from "../progress/ProgressProvider";
import { createLedger } from "./ledger-schema";
import { LEDGER_BACKUP_KEY, LEDGER_STORAGE_KEY, loadLedger } from "./ledger-storage";
import { useBountyLedger, type LedgerClock } from "./useBountyLedger";

let now = new Date("2027-03-10T14:00:00Z");
const clock: LedgerClock = { now: () => now, timeZone: () => "America/New_York" };
const wrapper = ({ children }: { children: ReactNode }) => <ProgressProvider>{children}</ProgressProvider>;

describe("useBountyLedger", () => {
  beforeEach(() => {
    localStorage.clear();
    now = new Date("2027-03-10T14:00:00Z");
  });
  afterEach(() => localStorage.clear());

  it("persists today's assignment by the time it is first rendered", () => {
    const { result } = renderHook(() => useBountyLedger({ clock }), { wrapper });
    expect(result.current.today.kind).toBe("assigned");
    const stored = loadLedger(localStorage);
    expect(stored.status).toBe("ok");
    if (stored.status === "ok") expect(stored.ledger.assignments).toEqual(result.current.ledger.assignments);
  });

  it("picks up another tab's write from the storage event", () => {
    const { result } = renderHook(() => useBountyLedger({ clock }), { wrapper });
    const other = { ...result.current.ledger, learnerSeed: 42 };
    act(() => {
      localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(other));
      window.dispatchEvent(new StorageEvent("storage", { key: LEDGER_STORAGE_KEY }));
    });
    expect(result.current.ledger.learnerSeed).toBe(42);
    expect(result.current.ledger.assignments).toEqual(other.assignments);
  });

  it("moves to the new day when the tab regains focus after midnight", () => {
    const { result } = renderHook(() => useBountyLedger({ clock }), { wrapper });
    now = new Date("2027-03-11T05:00:00Z");
    act(() => void window.dispatchEvent(new Event("focus")));
    expect(result.current.today).toMatchObject({ kind: "assigned", localDate: "2027-03-11", created: true });
    expect(result.current.ledger.assignments[0].status).toBe("expired");
  });

  it("tells the learner when corrupt data was backed up", () => {
    localStorage.setItem(LEDGER_STORAGE_KEY, "{broken");
    const { result } = renderHook(() => useBountyLedger({ clock }), { wrapper });
    expect(result.current.recovered).toBe(true);
    expect(localStorage.getItem(LEDGER_BACKUP_KEY)).toBe("{broken");
  });

  it("reset clears history, picks a new seed and assigns today again", () => {
    const { result } = renderHook(() => useBountyLedger({ clock }), { wrapper });
    const seed = result.current.ledger.learnerSeed;
    act(() => result.current.reset());
    expect(result.current.ledger.assignments).toHaveLength(1);
    expect(result.current.ledger.learnerSeed).not.toBe(seed);
    expect(result.current.ledger.archived).toEqual(createLedger(0).archived);
    expect(JSON.parse(result.current.exportFile.json)).toEqual(result.current.ledger);
  });
});
