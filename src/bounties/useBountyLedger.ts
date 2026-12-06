import { useCallback, useEffect, useMemo, useState } from "react";

import { BOUNTY_CATALOG_VERSION, bounties } from "../content/bounties";
import { useProgress } from "../progress/ProgressProvider";
import { ensureToday, type Today } from "./ledger";
import type { Ledger } from "./ledger-schema";
import { exportLedger, LEDGER_STORAGE_KEY, resetLedger, updateLedger, type StorageLike } from "./ledger-storage";

/** Injected so tests (and Playwright's page.clock) can step through days and zones. */
export type LedgerClock = { now: () => Date; timeZone: () => string };

export const systemClock: LedgerClock = {
  now: () => new Date(),
  timeZone: () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
};

export type BountyLedgerState = {
  ledger: Ledger;
  today: Today;
  /** Corrupt or unknown data was backed up and the ledger restarted: tell the learner. */
  recovered: boolean;
  /** False when storage refused the write (quota or privacy mode). */
  saved: boolean;
};

/**
 * Today's bounty and the history, kept in step with storage (ADR 0003 §5, §7).
 * Reconciles on load, whenever progress changes, when another tab writes the
 * ledger, and when the tab regains focus (so a board left open past
 * midnight moves to the new day).
 *
 * `clock` and `storage` must be stable (module constants or memoized):
 * a new object on every render would re-run the sync on every render.
 */
export function useBountyLedger(options: { clock?: LedgerClock; storage?: StorageLike } = {}) {
  const clock = options.clock ?? systemClock;
  const storage = options.storage ?? localStorage;
  const { progress } = useProgress();

  const sync = useCallback(
    (recoveredBefore = false): BountyLedgerState => {
      const result = updateLedger(storage, (ledger) => {
        const { ledger: next, today } = ensureToday(ledger, {
          now: clock.now(),
          timeZone: clock.timeZone(),
          bounties,
          catalogVersion: BOUNTY_CATALOG_VERSION,
          progress,
        });
        return { ledger: next, value: today };
      });
      return {
        ledger: result.ledger,
        today: result.value,
        recovered: recoveredBefore || result.recovered,
        saved: result.saved,
      };
    },
    [clock, storage, progress]
  );

  const [state, setState] = useState<BountyLedgerState>(() => sync());

  // Progress changed (or the clock/storage did): reconcile against storage,
  // an external system, and publish the result. Idempotent, so the extra
  // run on mount writes nothing new.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState((previous) => sync(previous.recovered));
  }, [sync]);

  useEffect(() => {
    const refresh = () => setState((previous) => sync(previous.recovered));
    const onStorage = (event: StorageEvent) => {
      if (event.key === LEDGER_STORAGE_KEY || event.key === null) refresh();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [sync]);

  const reset = useCallback(() => {
    resetLedger(storage);
    setState(sync());
  }, [storage, sync]);

  const exportFile = useMemo(() => exportLedger(state.ledger), [state.ledger]);

  return { ...state, reset, exportFile };
}
