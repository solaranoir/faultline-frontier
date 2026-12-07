import { SyncError, type ChangesPage, type LogClient } from "../log-client";
import { mergeAssignment, recordKey, type SyncRecord } from "../records";

/**
 * An in-memory learner log for tests, with the server's rules
 * (services/log: store.py): idempotent writes, immutable attempts, earliest
 * completion, bounty rows by mergeAssignment, first seed wins, and a
 * sequence cursor bumped on every change.
 */
type Row = { record: SyncRecord; seq: number };
type Learner = { secret: string; rows: Map<string, Row> };

export class FakeLog {
  learners = new Map<string, Learner>();
  seq = 0;
  pageSize = 500;
  /** Requests made, by method, for assertions. */
  calls: string[] = [];

  register(id: string, secret: string): number {
    const learner = this.learners.get(id);
    if (!learner) {
      this.learners.set(id, { secret, rows: new Map() });
      return 201;
    }
    return learner.secret === secret ? 200 : 401;
  }

  private auth(id: string, secret: string): Learner | null {
    const learner = this.learners.get(id);
    return learner && learner.secret === secret ? learner : null;
  }

  push(id: string, secret: string, records: SyncRecord[]): number {
    const learner = this.auth(id, secret);
    if (!learner) return 401;
    for (const record of records) {
      const key = recordKey(record);
      const existing = learner.rows.get(key);
      const merged = existing ? merge(existing.record, record) : record;
      if (!existing || JSON.stringify(merged) !== JSON.stringify(existing.record))
        learner.rows.set(key, { record: merged, seq: ++this.seq });
    }
    return 200;
  }

  changes(id: string, secret: string, since: number): ChangesPage | null {
    const learner = this.auth(id, secret);
    if (!learner) return null;
    const rows = [...learner.rows.values()].filter((r) => r.seq > since).sort((a, b) => a.seq - b.seq);
    const page = rows.slice(0, this.pageSize);
    return {
      records: page.map((r) => structuredClone(r.record)),
      cursor: page.at(-1)?.seq ?? since,
      more: rows.length > page.length,
    };
  }

  remove(id: string, secret: string): number {
    if (!this.auth(id, secret)) return 401;
    this.learners.delete(id);
    return 204;
  }

  /** Every stored record for a learner, by key. */
  stored(id: string): SyncRecord[] {
    return [...(this.learners.get(id)?.rows.values() ?? [])].map((r) => r.record);
  }

  /** A LogClient backed by this fake. `fail` lets a test cut the network before a call. */
  client(fail: (call: string) => boolean = () => false): LogClient {
    const guard = (call: string) => {
      this.calls.push(call);
      if (fail(call)) throw new SyncError("offline", "The sync server couldn't be reached.");
    };
    const check = (status: number) => {
      if (status === 401) throw new SyncError("unrecognised", "unrecognised");
    };
    return {
      register: async (id, secret) => {
        guard("register");
        check(this.register(id, secret));
      },
      push: async (id, secret, records) => {
        guard("push");
        check(this.push(id, secret, structuredClone(records)));
      },
      changes: async (id, secret, since) => {
        guard("changes");
        const page = this.changes(id, secret, since);
        if (!page) throw new SyncError("unrecognised", "unrecognised");
        return page;
      },
      remove: async (id, secret) => {
        guard("remove");
        check(this.remove(id, secret));
      },
    };
  }

  /** Answers an HTTP request as the real API would (for Playwright's page.route). */
  handle(method: string, path: string, authorization: string | null, body: string | null): { status: number; json?: unknown } {
    const secret = authorization?.replace(/^Bearer /, "") ?? "";
    const match = /^\/v1\/learners\/([0-9a-f-]{36})(\/records|\/changes)?$/.exec(path.split("?")[0]);
    if (!match) return { status: 404 };
    const [, id, sub] = match;
    if (method === "PUT" && !sub) {
      const status = this.register(id, secret);
      return { status, json: status === 401 ? { detail: "A valid learner secret is required." } : { status: "ok" } };
    }
    if (method === "POST" && sub === "/records") {
      const status = this.push(id, secret, (JSON.parse(body ?? "{}") as { records: SyncRecord[] }).records);
      return { status, json: {} };
    }
    if (method === "GET" && sub === "/changes") {
      const since = Number(new URLSearchParams(path.split("?")[1]).get("since") ?? 0);
      const page = this.changes(id, secret, since);
      return page ? { status: 200, json: page } : { status: 401, json: {} };
    }
    if (method === "DELETE" && !sub) return { status: this.remove(id, secret) };
    return { status: 405 };
  }
}

function merge(existing: SyncRecord, incoming: SyncRecord): SyncRecord {
  if (existing.kind === "completion" && incoming.kind === "completion")
    return Date.parse(incoming.body.at) < Date.parse(existing.body.at) ? incoming : existing;
  if (existing.kind === "bounty-assignment" && incoming.kind === "bounty-assignment")
    return { ...existing, body: mergeAssignment(existing.body, incoming.body) };
  return existing;
}
