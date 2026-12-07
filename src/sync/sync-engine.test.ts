import { describe, expect, it } from "vitest";

import { createLedger, type Ledger } from "../bounties/ledger-schema";
import { peekLedger, updateLedger, type StorageLike } from "../bounties/ledger-storage";
import { ProgressSchema, type Progress } from "../progress/progress-schema";
import type { LogClient } from "./log-client";
import { recordsFrom } from "./records";
import { syncOnce } from "./sync-engine";
import { loadSyncState, newSyncState, saveSyncState } from "./sync-state";
import { FakeLog } from "./testing/fake-log";

const LEARNER = "00000000-0000-4000-8000-00000000abcd";
const SECRET = "AAAAABBBBBCCCCCDDDDDEEEEEE";
let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const at = (minute: number) => new Date(Date.UTC(2027, 2, 1, 0, minute)).toISOString();

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

/** A browser: its progress, storage (ledger and sync state) and a client. */
function device(client: LogClient) {
  const storage = memoryStorage();
  let progress: Progress = { version: 1, lessons: {} };
  saveSyncState(storage, newSyncState(LEARNER, SECRET));
  return {
    storage,
    get progress() {
      return progress;
    },
    quiz(slug: string, minute: number) {
      const lesson = progress.lessons[slug] ?? { quizAttempts: [], challengeAttempts: [] };
      progress = {
        ...progress,
        lessons: { ...progress.lessons, [slug]: { ...lesson, quizAttempts: [...lesson.quizAttempts, { id: uuid(), score: 100, passed: true, completedAt: at(minute) }] } },
      };
    },
    sync(over: LogClient = client) {
      return syncOnce({
        client: over,
        getProgress: () => progress,
        updateProgress: (update) => {
          progress = update(progress);
        },
        updateLedger: (update) => updateLedger(storage, (l: Ledger) => ({ ledger: update(l), value: null })).ledger,
        getLedger: () => peekLedger(storage),
        loadState: () => loadSyncState(storage),
        saveState: (state) => saveSyncState(storage, state),
        now: () => new Date("2027-03-02T00:00:00Z"),
      });
    },
  };
}

const quizIds = (p: Progress) => Object.values(p.lessons).flatMap((l) => l.quizAttempts.map((a) => a.id)).sort();

describe("sync engine", () => {
  it("two devices converge on the same history", async () => {
    const log = new FakeLog();
    log.register(LEARNER, SECRET);
    const a = device(log.client());
    const b = device(log.client());
    a.quiz("stale-marshal", 1);
    b.quiz("stale-marshal", 2);
    b.quiz("breaker-ridge", 3);
    await a.sync();
    await b.sync();
    await a.sync();
    expect(quizIds(a.progress)).toHaveLength(3);
    expect(ProgressSchema.parse(a.progress)).toEqual(ProgressSchema.parse(b.progress));
  });

  it("pushes only what changed since the last round", async () => {
    const log = new FakeLog();
    log.register(LEARNER, SECRET);
    const a = device(log.client());
    a.quiz("stale-marshal", 1);
    expect(await a.sync()).toMatchObject({ pushed: 1 });
    // The next round pulls its own push back once (the cursor can't skip
    // other devices' writes), merges it as a no-op, and pushes nothing.
    expect(await a.sync()).toMatchObject({ pushed: 0, pulled: 1 });
    expect(await a.sync()).toMatchObject({ pushed: 0, pulled: 0 });
    a.quiz("stale-marshal", 2);
    expect(await a.sync()).toMatchObject({ pushed: 1 });
    expect(loadSyncState(a.storage)?.lastSyncedAt).toBe("2027-03-02T00:00:00.000Z");
  });

  it("losing the network mid-push loses nothing and duplicates nothing", async () => {
    const log = new FakeLog();
    log.register(LEARNER, SECRET);
    // Over 400 records, so the push is two batches; the network drops before the second.
    const a = device(log.client());
    for (let i = 0; i < 450; i++) a.quiz("stale-marshal", i);
    let pushes = 0;
    await expect(a.sync(log.client((call) => call === "push" && ++pushes === 2))).rejects.toThrow("couldn't be reached");
    expect(log.stored(LEARNER)).toHaveLength(400);
    expect(await a.sync()).toMatchObject({ pushed: 50 });
    expect(log.stored(LEARNER)).toHaveLength(450);
    expect(new Set(log.stored(LEARNER).map((r) => JSON.stringify(r))).size).toBe(450);
  });

  it("losing the network mid-pull loses nothing and duplicates nothing", async () => {
    const log = new FakeLog();
    log.register(LEARNER, SECRET);
    log.pageSize = 10;
    const a = device(log.client());
    for (let i = 0; i < 25; i++) a.quiz("stale-marshal", i);
    await a.sync();
    const b = device(log.client());
    let pulls = 0;
    await expect(b.sync(log.client((call) => call === "changes" && ++pulls === 2))).rejects.toThrow();
    expect(loadSyncState(b.storage)?.cursor).toBe(0);
    await b.sync();
    expect(quizIds(b.progress)).toEqual(quizIds(a.progress));
  });

  it("imports an existing learner's older attempts, once", async () => {
    const log = new FakeLog();
    log.register(LEARNER, SECRET);
    const a = device(log.client());
    a.quiz("stale-marshal", 1);
    const before = a.progress.lessons["stale-marshal"].quizAttempts[0];
    // An attempt saved before attempt IDs existed.
    a.progress.lessons["stale-marshal"].quizAttempts.unshift({ score: 0, passed: false, completedAt: at(0) });
    await a.sync();
    await a.sync();
    expect(log.stored(LEARNER)).toHaveLength(2);
    expect(a.progress.lessons["stale-marshal"].quizAttempts[1]).toEqual(before);
    expect(a.progress.lessons["stale-marshal"].quizAttempts[0].id).toBeDefined();
  });

  it("carries bounty history, keeping the first device's seed", async () => {
    const log = new FakeLog();
    log.register(LEARNER, SECRET);
    const a = device(log.client());
    a.storage.setItem("faultline-frontier:bounty-ledger:v1", JSON.stringify(createLedger(11)));
    await a.sync();
    const b = device(log.client());
    b.storage.setItem("faultline-frontier:bounty-ledger:v1", JSON.stringify(createLedger(22)));
    await b.sync();
    expect(peekLedger(b.storage)?.learnerSeed).toBe(11);
    expect(recordsFrom(b.progress, peekLedger(b.storage))).toEqual(recordsFrom(a.progress, peekLedger(a.storage)));
  });

  it("does nothing when sync is off, and reports an unrecognised key", async () => {
    const log = new FakeLog();
    const a = device(log.client());
    await expect(a.sync()).rejects.toMatchObject({ kind: "unrecognised" });
    saveSyncState(a.storage, null);
    expect(await a.sync()).toEqual({ pulled: 0, pushed: 0, skipped: 0 });
  });
});
