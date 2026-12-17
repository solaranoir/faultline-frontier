import { z } from "zod";

import { AssignmentSchema, LedgerSchema, type Assignment, type Ledger } from "../bounties/ledger-schema";
import { MAX_EXPEDITION_RUNS, type ExpeditionProgress, type LessonProgress, type Progress } from "../progress/progress-schema";

/**
 * Local progress and bounty history as sync records, and the merge rules
 * that fold records back in (ADR 0004 §7). The server applies the same
 * rules (services/log/src/faultline_log/store.py), so devices converge.
 */

/*
 * The wire shapes: a mirror of the server's models
 * (services/log/src/faultline_log/models.py), with the same limits and no
 * unknown fields. The server refuses a whole batch if one record breaks them,
 * so a record that doesn't fit is never sent (recordsFrom). Both sides check
 * the shared fixtures in services/log/contract/records.json.
 */
const Slug = z.string().regex(/^[a-z0-9-]{1,100}$/);
const ItemId = z.string().min(1).max(100);
const IsoTime = z.string().max(40).datetime();
const Id = z.string().uuid();
const Rank = z.enum(["greenhorn", "deputy", "marshal"]);
const record = <V extends z.ZodTypeAny>(value: V, max: number) =>
  z.record(ItemId, value).refine((r) => Object.keys(r).length <= max, `at most ${max} entries`);

const QuizAttemptBody = z
  .object({
    id: Id,
    score: z.number().min(0).max(100),
    passed: z.boolean(),
    completedAt: IsoTime,
    answers: record(z.object({ chosen: z.array(z.string().max(100)).max(20), correct: z.boolean() }).strict(), 100).optional(),
  })
  .strict();

const ChallengeAttemptBody = z
  .object({
    id: Id,
    score: z.number().int().min(0).max(100),
    passed: z.boolean(),
    verdict: z.string().min(1).max(40),
    completedAt: IsoTime,
    tests: record(z.enum(["passed", "failed", "error", "skipped"]), 200).optional(),
  })
  .strict();

const LabRunBody = z
  .object({
    id: Id,
    labId: z.string().min(1).max(100),
    model: z.object({ id: z.string().min(1).max(100), version: z.number().int().positive() }).strict(),
    seed: z.number().int(),
    controls: z
      .record(z.string().max(100), z.union([z.number(), z.string().max(100)]))
      .refine((r) => Object.keys(r).length <= 50, "at most 50 controls"),
    status: z.enum(["completed", "budget-exhausted", "error"]),
    goals: record(z.enum(["met", "not-met", "no-data", "not-evaluated"]), 50),
    assertions: record(z.enum(["passed", "failed", "inconclusive", "not-evaluated"]), 20).optional(),
    traceHash: z.string().regex(/^[0-9a-f]{8}$/),
    workload: z.string().regex(/^[0-9a-f]{8}$/).optional(),
    completedAt: IsoTime,
  })
  .strict();

/** A graded expedition stage (ADR 0005 §9, #180): outcomes only, never the learner's files. */
const ExpeditionRunBody = z
  .object({
    id: Id,
    stageId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
    version: z.string().regex(/^[0-9a-f]{64}$/),
    passed: z.boolean(),
    verdict: z.string().min(1).max(40),
    completedAt: IsoTime,
    tests: record(z.enum(["passed", "failed", "error", "skipped"]), 200).optional(),
  })
  .strict();

const AssignmentBody = z
  .object({
    localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    timeZone: z.string().min(1).max(64),
    catalogVersion: z.number().int().positive(),
    assignedAt: IsoTime,
    snapshot: z
      .object({
        title: z.string().min(1).max(200),
        kind: z.enum(["quiz", "challenge", "lab"]),
        ref: Slug,
        rank: Rank,
        reward: z.object({ title: z.string().min(1).max(200), points: z.number().int().nonnegative() }).strict(),
      })
      .strict(),
    reason: z.object({ code: z.string().min(1).max(40), rank: Rank, tierSize: z.number().int().nonnegative() }).strict().optional(),
    status: z.enum(["assigned", "expired", "claimed", "claimed-late"]),
    evidenceRef: z.object({ completedAt: IsoTime }).strict().optional(),
  })
  .strict()
  // And what this device's ledger can hold (known reason codes, for one), so merging never throws.
  .pipe(AssignmentSchema);

export const SyncRecordSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("quiz-attempt"), slug: Slug, body: QuizAttemptBody }).strict(),
  z.object({ kind: z.literal("challenge-attempt"), slug: Slug, body: ChallengeAttemptBody }).strict(),
  z.object({ kind: z.literal("lab-run"), slug: Slug, body: LabRunBody }).strict(),
  // Slug: the expedition's, not a lesson's.
  z.object({ kind: z.literal("expedition-run"), slug: Slug, body: ExpeditionRunBody }).strict(),
  z
    .object({
      kind: z.literal("completion"),
      slug: Slug,
      body: z.object({ which: z.enum(["lesson", "simulation"]), at: IsoTime }).strict(),
    })
    .strict(),
  z.object({ kind: z.literal("bounty-assignment"), body: AssignmentBody }).strict(),
  z
    .object({ kind: z.literal("bounty-seed"), body: z.object({ learnerSeed: z.number().int().min(0).max(0xffffffff) }).strict() })
    .strict(),
]);
export type SyncRecord = z.infer<typeof SyncRecordSchema>;
type Kind = SyncRecord["kind"];

/** Unique per learner: the server's (kind, record key). */
export function recordKey(record: SyncRecord): string {
  switch (record.kind) {
    case "completion":
      return `${record.kind}|${record.slug}|${record.body.which}`;
    case "bounty-assignment":
      return `${record.kind}|${record.body.localDate}`;
    case "bounty-seed":
      return record.kind;
    default:
      return `${record.kind}|${record.slug}|${record.body.id}`;
  }
}

/** JSON with sorted keys, so the same record always serialises the same way. */
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** cyrb53: a fast 53-bit string hash. Not cryptographic; it only spots changed records. */
export function hash53(text: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** Identifies a record and its content: changes when the record does. */
export const fingerprint = (record: SyncRecord) => hash53(`${recordKey(record)}\n${stableJson(record.body)}`);

/**
 * Attempts saved before attempt IDs (#165) get one derived from their
 * content, so it's the same however many times this runs.
 */
export function derivedId(...parts: string[]): string {
  const text = parts.join("|");
  // Three 53-bit hashes give 42 hex digits; a UUID needs 32, with version 8 and the RFC variant.
  const hex = [1, 2, 3].map((seed) => parseInt(hash53(text, seed), 36).toString(16).padStart(14, "0")).join("");
  const variant = ((parseInt(hex[16], 16) & 3) | 8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Gives every attempt and lab run an ID. Returns the same object if all have one. */
export function withIds(progress: Progress): Progress {
  let changed = false;
  const lessons: Record<string, LessonProgress> = {};
  for (const [slug, lesson] of Object.entries(progress.lessons)) {
    const fill = <T extends { id?: string; completedAt: string }>(items: T[] | undefined, kind: string) =>
      items?.map((item, index) => {
        if (item.id) return item;
        changed = true;
        return { ...item, id: derivedId(slug, kind, item.completedAt, String(index)) };
      });
    lessons[slug] = {
      ...lesson,
      quizAttempts: fill(lesson.quizAttempts, "quiz")!,
      challengeAttempts: fill(lesson.challengeAttempts, "challenge")!,
      ...(lesson.labRuns ? { labRuns: fill(lesson.labRuns, "lab") } : {}),
    };
  }
  let expeditions = progress.expeditions;
  if (expeditions) {
    expeditions = Object.fromEntries(
      Object.entries(expeditions).map(([slug, expedition]) => [
        slug,
        {
          runs: expedition.runs.map((run, index) => {
            if (run.id) return run;
            changed = true;
            return { ...run, id: derivedId(slug, "expedition", run.completedAt, String(index)) };
          }),
        },
      ])
    );
  }
  return changed ? { ...progress, lessons, ...(expeditions ? { expeditions } : {}) } : progress;
}

/**
 * Every record for this device's history that the server will take. Attempts
 * without an ID are skipped (run withIds first), and so is any record outside
 * the server's limits, so one can never stop the rest from syncing.
 */
export function recordsFrom(progress: Progress, ledger: Ledger | null): SyncRecord[] {
  return candidateRecords(progress, ledger).filter((record) => SyncRecordSchema.safeParse(record).success);
}

/** Every record for this device's history, before the server's limits are checked. */
export function candidateRecords(progress: Progress, ledger: Ledger | null): SyncRecord[] {
  const records: SyncRecord[] = [];
  for (const [slug, lesson] of Object.entries(progress.lessons)) {
    if (!Slug.safeParse(slug).success) continue;
    for (const body of lesson.quizAttempts) if (body.id) records.push({ kind: "quiz-attempt", slug, body: body as never });
    for (const body of lesson.challengeAttempts ?? []) if (body.id) records.push({ kind: "challenge-attempt", slug, body: body as never });
    for (const body of lesson.labRuns ?? []) if (body.id) records.push({ kind: "lab-run", slug, body: body as never });
    if (lesson.lessonCompletedAt) records.push({ kind: "completion", slug, body: { which: "lesson", at: lesson.lessonCompletedAt } });
    if (lesson.simulationCompletedAt)
      records.push({ kind: "completion", slug, body: { which: "simulation", at: lesson.simulationCompletedAt } });
  }
  for (const [slug, expedition] of Object.entries(progress.expeditions ?? {})) {
    for (const body of expedition.runs) if (body.id) records.push({ kind: "expedition-run", slug, body: body as never });
  }
  if (ledger) {
    for (const body of ledger.assignments) records.push({ kind: "bounty-assignment", body });
    records.push({ kind: "bounty-seed", body: { learnerSeed: ledger.learnerSeed } });
  }
  return records;
}

/** Keeps the records this device can store; anything else is skipped, never applied. */
export function validRecords(input: unknown[]): { records: SyncRecord[]; skipped: number } {
  const records: SyncRecord[] = [];
  for (const item of input) {
    const parsed = SyncRecordSchema.safeParse(item);
    if (parsed.success) records.push(parsed.data);
  }
  return { records, skipped: input.length - records.length };
}

const ofKind = <K extends Kind>(records: SyncRecord[], kind: K) =>
  records.filter((r): r is Extract<SyncRecord, { kind: K }> => r.kind === kind);

function union<T extends { id?: string; completedAt: string }>(local: T[] | undefined, remote: T[]): T[] {
  const byId = new Map<string, T>();
  for (const item of local ?? []) byId.set(item.id ?? `local:${byId.size}`, item);
  for (const item of remote) if (!byId.has(item.id!)) byId.set(item.id!, item);
  return [...byId.values()].sort((a, b) =>
    a.completedAt < b.completedAt ? -1 : a.completedAt > b.completedAt ? 1 : (a.id ?? "") < (b.id ?? "") ? -1 : 1
  );
}

const earliest = (a: string | undefined, b: string | undefined) =>
  a === undefined ? b : b === undefined ? a : Date.parse(b) < Date.parse(a) ? b : a;

/** Folds records into progress: attempts by union of IDs, completions earliest first. */
export function applyToProgress(progress: Progress, records: SyncRecord[]): Progress {
  progress = applyExpeditionRuns(progress, ofKind(records, "expedition-run"));
  const slugs = new Set(records.flatMap((r) => ("slug" in r && r.kind !== "expedition-run" ? [r.slug] : [])));
  if (slugs.size === 0) return progress;
  const lessons = { ...progress.lessons };
  for (const slug of slugs) {
    const mine = records.filter((r) => "slug" in r && r.slug === slug);
    const lesson: LessonProgress = lessons[slug] ?? { quizAttempts: [], challengeAttempts: [] };
    const completions = ofKind(mine, "completion");
    const at = (which: "lesson" | "simulation") => completions.find((c) => c.body.which === which)?.body.at;
    const labRuns = ofKind(mine, "lab-run").map((r) => r.body);
    lessons[slug] = {
      ...lesson,
      quizAttempts: union(lesson.quizAttempts, ofKind(mine, "quiz-attempt").map((r) => r.body)),
      challengeAttempts: union(lesson.challengeAttempts, ofKind(mine, "challenge-attempt").map((r) => r.body)),
      ...(lesson.labRuns || labRuns.length ? { labRuns: union(lesson.labRuns, labRuns) } : {}),
      ...withOptional("lessonCompletedAt", earliest(lesson.lessonCompletedAt, at("lesson"))),
      ...withOptional("simulationCompletedAt", earliest(lesson.simulationCompletedAt, at("simulation"))),
    };
  }
  return { ...progress, lessons };
}

/** Expedition runs by union of IDs, keeping the most recent MAX_EXPEDITION_RUNS, as recording does. */
function applyExpeditionRuns(progress: Progress, records: Extract<SyncRecord, { kind: "expedition-run" }>[]): Progress {
  if (records.length === 0) return progress;
  const expeditions: Record<string, ExpeditionProgress> = { ...progress.expeditions };
  for (const slug of new Set(records.map((r) => r.slug))) {
    const remote = records.filter((r) => r.slug === slug).map((r) => r.body);
    expeditions[slug] = { runs: union(expeditions[slug]?.runs, remote).slice(-MAX_EXPEDITION_RUNS) };
  }
  return { ...progress, expeditions };
}

const withOptional = <K extends string>(key: K, value: string | undefined) =>
  (value === undefined ? {} : { [key]: value }) as Partial<Record<K, string>>;

const STATUS_ORDER: Record<Assignment["status"], number> = { assigned: 0, expired: 1, claimed: 2, "claimed-late": 2 };

/** The server's rule for one date: the earliest row, with the furthest-forward status. */
export function mergeAssignment(local: Assignment, remote: Assignment): Assignment {
  const keep = Date.parse(remote.assignedAt) < Date.parse(local.assignedAt) ? remote : local;
  const other = keep === remote ? local : remote;
  if (STATUS_ORDER[other.status] <= STATUS_ORDER[keep.status]) return keep;
  const merged: Assignment = { ...keep, status: other.status };
  if (other.evidenceRef) merged.evidenceRef = other.evidenceRef;
  return merged;
}

/**
 * Folds records into the bounty history. The seed from the first device to
 * sync wins. Rows older than this device's oldest row are skipped once it has
 * archived any, because they may already be counted in its archived totals.
 */
export function applyToLedger(ledger: Ledger, records: SyncRecord[]): Ledger {
  const seed = ofKind(records, "bounty-seed")[0]?.body.learnerSeed;
  const rows = new Map(ledger.assignments.map((row) => [row.localDate, row]));
  const hasArchived = Object.values(ledger.archived).some((t) => t.claimed + t.claimedLate + t.expired > 0);
  const oldest = ledger.assignments.map((a) => a.localDate).sort()[0];
  for (const { body } of ofKind(records, "bounty-assignment")) {
    if (hasArchived && oldest && body.localDate < oldest) continue;
    const local = rows.get(body.localDate);
    rows.set(body.localDate, local ? mergeAssignment(local, body) : body);
  }
  const assignments = [...rows.values()].sort((a, b) => (a.localDate < b.localDate ? -1 : 1));
  return LedgerSchema.parse({ ...ledger, learnerSeed: seed ?? ledger.learnerSeed, assignments });
}
