import { z } from "zod";

import type { Expedition } from "../../schemas/expedition";

/**
 * The learner's expedition workspace, kept in this browser (ADR 0005 §9). One
 * entry per expedition, naming the content version (fingerprint) it was made
 * against. Files carry forward from stage to stage; each stage remembers the
 * workspace as it was when the learner first opened it, which is what
 * "Reset this stage" restores. Only files that differ from their starters are
 * stored. Every read and write tolerates unavailable or full storage.
 */
const PREFIX = "faultline-frontier:expedition:v1:";

const FilesSchema = z.record(z.string(), z.string());

export const ExpeditionDraftSchema = z.object({
  version: z.string(),
  stageId: z.string(),
  files: FilesSchema,
  stageStarts: z.record(z.string(), FilesSchema),
  hintsShown: z.record(z.string(), z.number().int().nonnegative()),
  /** Stages with a passing verification, and stages verified at all. Results move to the Marshal's Log in 6.7. */
  passed: z.array(z.string()),
  attempted: z.array(z.string()),
});
export type ExpeditionDraft = z.infer<typeof ExpeditionDraftSchema>;

export type LoadedDraft = { draft: ExpeditionDraft; updated: boolean };

export const draftKey = (expeditionId: string) => PREFIX + expeditionId;

export function emptyDraft(expedition: Expedition): ExpeditionDraft {
  return {
    version: expedition.fingerprint,
    stageId: expedition.stages[0].id,
    files: {},
    stageStarts: {},
    hintsShown: {},
    passed: [],
    attempted: [],
  };
}

function editablePaths(expedition: Expedition, stageId?: string): Set<string> {
  const index = stageId === undefined ? expedition.stages.length - 1 : expedition.stages.findIndex((s) => s.id === stageId);
  return new Set(
    expedition.stages
      .slice(0, index + 1)
      .flatMap((s) => s.files)
      .filter((f) => f.editable)
      .map((f) => f.path)
  );
}

function starters(expedition: Expedition): Map<string, string> {
  return new Map(expedition.stages.flatMap((s) => s.files).map((f) => [f.path, f.content]));
}

/** Drops files equal to their starters, and any path that isn't editable. */
function compact(expedition: Expedition, files: Record<string, string>): Record<string, string> {
  const editable = editablePaths(expedition);
  const starter = starters(expedition);
  return Object.fromEntries(Object.entries(files).filter(([path, text]) => editable.has(path) && starter.get(path) !== text));
}

/**
 * The saved draft. A draft from an earlier content version keeps the learner's
 * code for files that are still editable, and starts its stage history afresh
 * (`updated` tells the page to say so).
 */
export function loadExpeditionDraft(expedition: Expedition): LoadedDraft {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(draftKey(expedition.id));
  } catch {
    // Storage blocked: start fresh.
  }
  const parsed = raw === null ? null : ExpeditionDraftSchema.safeParse(safeJson(raw));
  if (!parsed?.success) return { draft: emptyDraft(expedition), updated: false };
  const draft = parsed.data;
  const known = expedition.stages.some((s) => s.id === draft.stageId);
  if (draft.version === expedition.fingerprint && known) {
    return { draft: { ...draft, files: compact(expedition, draft.files) }, updated: false };
  }
  return {
    draft: {
      ...emptyDraft(expedition),
      stageId: known ? draft.stageId : expedition.stages[0].id,
      files: compact(expedition, draft.files),
    },
    updated: true,
  };
}

/** ADR 0005 §10: a draft stays under this many bytes in local storage. */
export const DRAFT_BUDGET_BYTES = 220_000;

/**
 * The stored form of a draft. If it would exceed the budget, stages' starting
 * snapshots are dropped, the current stage's last (resetting such a stage then
 * restores its starter files). The learner's current files are always kept.
 */
export function serializeDraft(expedition: Expedition, draft: ExpeditionDraft): string {
  let stored: ExpeditionDraft = { ...draft, files: compact(expedition, draft.files) };
  let text = JSON.stringify(stored);
  // Other stages' snapshots first, in stage order; the current stage's last.
  const ids = expedition.stages.map((s) => s.id);
  const droppable = [...ids.filter((id) => id !== draft.stageId), draft.stageId].filter((id) => stored.stageStarts[id]);
  for (const stageId of droppable) {
    if (new TextEncoder().encode(text).length <= DRAFT_BUDGET_BYTES) break;
    const { [stageId]: _dropped, ...rest } = stored.stageStarts;
    void _dropped;
    stored = { ...stored, stageStarts: rest };
    text = JSON.stringify(stored);
  }
  return text;
}

export function saveExpeditionDraft(expedition: Expedition, draft: ExpeditionDraft): void {
  try {
    localStorage.setItem(draftKey(expedition.id), serializeDraft(expedition, draft));
  } catch {
    // Storage full or blocked: the workspace keeps working without persistence.
  }
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export type WorkspaceFile = { path: string; content: string; editable: boolean; stageId: string };

/** Every file of the workspace at a stage, in the order the stages introduce them. */
export function workspaceAt(expedition: Expedition, draft: ExpeditionDraft, stageId: string): WorkspaceFile[] {
  const index = expedition.stages.findIndex((s) => s.id === stageId);
  return expedition.stages.slice(0, index + 1).flatMap((stage) =>
    stage.files.map((f) => ({
      path: f.path,
      editable: f.editable,
      stageId: stage.id,
      content: f.editable ? (draft.files[f.path] ?? f.content) : f.content,
    }))
  );
}

/** What a run sends: only the editable files, never the read-only ones (contract §8.1). */
export function runFiles(expedition: Expedition, draft: ExpeditionDraft, stageId: string): Record<string, string> {
  return Object.fromEntries(
    workspaceAt(expedition, draft, stageId)
      .filter((f) => f.editable)
      .map((f) => [f.path, f.content])
  );
}

/** Opens a stage, remembering its starting workspace the first time. */
export function enterStage(expedition: Expedition, draft: ExpeditionDraft, stageId: string): ExpeditionDraft {
  if (draft.stageStarts[stageId]) return { ...draft, stageId };
  const editable = editablePaths(expedition, stageId);
  const snapshot = compact(
    expedition,
    Object.fromEntries(Object.entries(draft.files).filter(([path]) => editable.has(path)))
  );
  return { ...draft, stageId, stageStarts: { ...draft.stageStarts, [stageId]: snapshot } };
}

/** Restores the stage's editable files to how they were when it was first opened. */
export function resetStage(expedition: Expedition, draft: ExpeditionDraft, stageId: string): ExpeditionDraft {
  const editable = editablePaths(expedition, stageId);
  const start = draft.stageStarts[stageId] ?? {};
  const kept = Object.fromEntries(Object.entries(draft.files).filter(([path]) => !editable.has(path)));
  return { ...draft, files: { ...kept, ...start } };
}

/** Whether the learner has changed any file this stage can edit since opening it. */
export function stageChanged(expedition: Expedition, draft: ExpeditionDraft, stageId: string): boolean {
  const editable = editablePaths(expedition, stageId);
  const start = draft.stageStarts[stageId] ?? {};
  const current = compact(expedition, draft.files);
  return [...editable].some((path) => (current[path] ?? null) !== (start[path] ?? null));
}

export type StageStatus = "not-started" | "in-progress" | "passed";

export function stageStatus(draft: ExpeditionDraft, stageId: string): StageStatus {
  if (draft.passed.includes(stageId)) return "passed";
  if (draft.attempted.includes(stageId) || draft.stageStarts[stageId]) return "in-progress";
  return "not-started";
}

/** Every saved expedition draft, by expedition ID, for the Marshal's Log's export (issue 180). Unreadable ones are left out. */
export function exportExpeditionDrafts(storage: Pick<Storage, "length" | "key" | "getItem">): Record<string, unknown> {
  const drafts: Record<string, unknown> = {};
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(PREFIX)) continue;
      const value = safeJson(storage.getItem(key) ?? "");
      if (value !== null) drafts[key.slice(PREFIX.length)] = value;
    }
  } catch {
    // Storage blocked: nothing to export.
  }
  return drafts;
}

/** Deletes every saved expedition draft (the Marshal's Log's delete, issue 180). */
export function resetExpeditionDrafts(storage: Pick<Storage, "length" | "key" | "removeItem">): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key?.startsWith(PREFIX)) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Storage blocked: there is nothing stored to delete.
  }
}
