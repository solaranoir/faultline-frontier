import type { SyncRecord } from "./records";

/** The learner log API (services/log; ADR 0004 §7). */

export type SyncErrorKind = "offline" | "unrecognised" | "server";

export class SyncError extends Error {
  readonly kind: SyncErrorKind;
  constructor(kind: SyncErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

/** Batches stay well under the server's 256 KB and 500-record limits. */
export const MAX_BATCH_RECORDS = 400;
export const MAX_BATCH_BYTES = 200 * 1024;

export type ChangesPage = { records: unknown[]; cursor: number; more: boolean };

export type LogClient = {
  register(learnerId: string, secret: string): Promise<void>;
  push(learnerId: string, secret: string, records: SyncRecord[]): Promise<void>;
  changes(learnerId: string, secret: string, since: number): Promise<ChangesPage>;
  remove(learnerId: string, secret: string): Promise<void>;
};

export function createLogClient(baseUrl: string, fetchImpl: typeof fetch = (...args) => fetch(...args)): LogClient {
  const base = baseUrl.replace(/\/+$/, "");

  async function call(method: string, path: string, secret: string, body?: unknown): Promise<Response> {
    let response: Response;
    try {
      response = await fetchImpl(`${base}${path}`, {
        method,
        headers: { Authorization: `Bearer ${secret}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
      });
    } catch {
      throw new SyncError("offline", "The sync server couldn't be reached.");
    }
    if (response.status === 401) throw new SyncError("unrecognised", "The sync server didn't recognise this device's key.");
    if (!response.ok) throw new SyncError("server", `The sync server answered ${response.status}.`);
    return response;
  }

  return {
    async register(learnerId, secret) {
      await call("PUT", `/v1/learners/${learnerId}`, secret);
    },
    async push(learnerId, secret, records) {
      await call("POST", `/v1/learners/${learnerId}/records`, secret, { records });
    },
    async changes(learnerId, secret, since) {
      const response = await call("GET", `/v1/learners/${learnerId}/changes?since=${since}`, secret);
      const page = (await response.json()) as Partial<ChangesPage>;
      if (!Array.isArray(page.records) || typeof page.cursor !== "number")
        throw new SyncError("server", "The sync server sent something unexpected.");
      return { records: page.records, cursor: page.cursor, more: page.more === true };
    },
    async remove(learnerId, secret) {
      await call("DELETE", `/v1/learners/${learnerId}`, secret);
    },
  };
}

/** Splits records into batches under both limits. */
export function batches(records: SyncRecord[]): SyncRecord[][] {
  const out: SyncRecord[][] = [];
  let current: SyncRecord[] = [];
  let bytes = 0;
  for (const record of records) {
    const size = JSON.stringify(record).length + 1;
    if (current.length && (current.length >= MAX_BATCH_RECORDS || bytes + size > MAX_BATCH_BYTES)) {
      out.push(current);
      current = [];
      bytes = 0;
    }
    current.push(record);
    bytes += size;
  }
  if (current.length) out.push(current);
  return out;
}
