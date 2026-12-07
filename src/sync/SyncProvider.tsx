import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { LEDGER_STORAGE_KEY, peekLedger, resetLedger, updateLedger } from "../bounties/ledger-storage";
import { useProgress } from "../progress/ProgressProvider";
import { logUrlFromEnv } from "./config";
import { createLogClient, SyncError, type LogClient } from "./log-client";
import { learnerIdFor } from "./recovery-code";
import { syncOnce } from "./sync-engine";
import { loadSyncState, newSyncState, saveSyncState, SYNC_STORAGE_KEY, type SyncState } from "./sync-state";

/**
 * Optional sync (#170; ADR 0004 §2, §3). Progress in this browser stays what
 * the app reads and writes; this copies it to the learner log in the
 * background. Nothing here ever blocks learning: failures only change the
 * status line.
 */

export type SyncPhase = "off" | "idle" | "syncing" | "offline" | "error" | "unrecognised";
export type SyncStatus = { phase: SyncPhase; lastSyncedAt?: string; skipped: number };

export type SyncContextValue = {
  available: boolean;
  status: SyncStatus;
  /** The recovery code's secret, while sync is on. */
  secret: string | null;
  turnOn: (secret: string) => Promise<void>;
  restore: (secret: string) => Promise<"restored" | "unknown-code">;
  syncNow: () => Promise<void>;
  signOut: (clearLocal: boolean) => void;
  deleteSynced: () => Promise<void>;
};

const UNAVAILABLE: SyncContextValue = {
  available: false,
  status: { phase: "off", skipped: 0 },
  secret: null,
  turnOn: async () => {},
  restore: async () => "unknown-code",
  syncNow: async () => {},
  signOut: () => {},
  deleteSynced: async () => {},
};

const SyncContext = createContext<SyncContextValue>(UNAVAILABLE);

/** After a change, wait this long for more before syncing. */
const DEBOUNCE_MS = 3000;
const PERIOD_MS = 5 * 60 * 1000;

/** One round at a time across tabs, where the browser supports Web Locks. */
function withLock<T>(run: () => Promise<T>): Promise<T> {
  const locks = (navigator as Navigator & { locks?: LockManager }).locks;
  return locks ? (locks.request("faultline-frontier:sync", run) as Promise<T>) : run();
}

const phaseFor = (error: unknown): SyncPhase =>
  error instanceof SyncError ? (error.kind === "unrecognised" ? "unrecognised" : error.kind === "offline" ? "offline" : "error") : "error";

export function SyncProvider({
  children,
  client: given,
  storage = localStorage,
  now = () => new Date(),
}: {
  children: ReactNode;
  client?: LogClient | null;
  storage?: Storage;
  now?: () => Date;
}) {
  const client = useMemo(() => {
    if (given !== undefined) return given;
    const url = logUrlFromEnv();
    return url ? createLogClient(url) : null;
  }, [given]);
  const { progress, mergeProgress, resetProgress } = useProgress();
  const [state, setState] = useState<SyncState | null>(() => loadSyncState(storage));
  const [status, setStatus] = useState<SyncStatus>(() => ({
    phase: state ? "idle" : "off",
    lastSyncedAt: state?.lastSyncedAt,
    skipped: 0,
  }));
  const running = useRef<Promise<void> | null>(null);
  const again = useRef(false);

  const refreshState = useCallback(() => {
    const next = loadSyncState(storage);
    setState(next);
    setStatus((s) => (next ? { ...s, phase: s.phase === "off" ? "idle" : s.phase, lastSyncedAt: next.lastSyncedAt } : { phase: "off", skipped: 0 }));
    return next;
  }, [storage]);

  const clock = useRef(now);
  useEffect(() => {
    clock.current = now;
  }, [now]);

  const run = useCallback((): Promise<void> => {
    if (!client || !loadSyncState(storage)) return Promise.resolve();
    if (running.current) {
      // A change arrived mid-round: go round once more when this one ends.
      again.current = true;
      return running.current;
    }
    setStatus((s) => ({ ...s, phase: "syncing" }));
    const round = (async () => {
      try {
        let summary;
        do {
          again.current = false;
          summary = await withLock(() =>
            syncOnce({
              client,
              getProgress: () => mergeProgress((p) => p),
              updateProgress: (update) => void mergeProgress(update),
              updateLedger: (update) => {
                const result = updateLedger(storage, (ledger) => ({ ledger: update(ledger), value: null }));
                window.dispatchEvent(new StorageEvent("storage", { key: LEDGER_STORAGE_KEY }));
                return result.ledger;
              },
              getLedger: () => peekLedger(storage),
              loadState: () => loadSyncState(storage),
              saveState: (next) => saveSyncState(storage, next),
              now: () => clock.current(),
            })
          );
        } while (again.current);
        const saved = loadSyncState(storage);
        setStatus({ phase: saved ? "idle" : "off", lastSyncedAt: saved?.lastSyncedAt, skipped: summary.skipped });
      } catch (error) {
        const phase = navigator.onLine === false ? "offline" : phaseFor(error);
        setStatus((s) => ({ ...s, phase }));
      } finally {
        running.current = null;
      }
    })();
    running.current = round;
    return round;
  }, [client, storage, mergeProgress]);

  const enabled = Boolean(client && state);

  // Sync on start, shortly after each change, when back online or visible, and every five minutes.
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => void run(), DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, progress, run]);

  useEffect(() => {
    if (!enabled) return;
    void run();
    const onVisible = () => document.visibilityState === "visible" && void run();
    const onOnline = () => void run();
    const onOffline = () => setStatus((s) => ({ ...s, phase: "offline" }));
    const interval = window.setInterval(() => void run(), PERIOD_MS);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, run]);

  // Another tab turned sync on or off, or finished a round.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === SYNC_STORAGE_KEY || event.key === null) refreshState();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [refreshState]);

  const start = useCallback(
    async (learnerId: string, secret: string) => {
      saveSyncState(storage, newSyncState(learnerId, secret));
      refreshState();
      await run();
    },
    [storage, refreshState, run]
  );

  const value = useMemo<SyncContextValue>(() => {
    if (!client) return UNAVAILABLE;
    return {
      available: true,
      status,
      secret: state?.secret ?? null,
      async turnOn(secret) {
        const learnerId = await learnerIdFor(secret);
        await client.register(learnerId, secret);
        await start(learnerId, secret);
      },
      async restore(secret) {
        const learnerId = await learnerIdFor(secret);
        try {
          await client.changes(learnerId, secret, 0);
        } catch (error) {
          if (error instanceof SyncError && error.kind === "unrecognised") return "unknown-code";
          throw error;
        }
        await start(learnerId, secret);
        return "restored";
      },
      syncNow: run,
      signOut(clearLocal) {
        saveSyncState(storage, null);
        if (clearLocal) {
          resetProgress();
          resetLedger(storage);
          window.dispatchEvent(new StorageEvent("storage", { key: LEDGER_STORAGE_KEY }));
        }
        refreshState();
      },
      async deleteSynced() {
        if (!state) return;
        await client.remove(state.learnerId, state.secret);
        saveSyncState(storage, null);
        refreshState();
      },
    };
  }, [client, status, state, start, run, storage, resetProgress, refreshState]);

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSync(): SyncContextValue {
  return useContext(SyncContext);
}
