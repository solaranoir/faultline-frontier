import { beforeEach, describe, expect, it } from "vitest";

import { getExpedition } from "../../content/expeditions";
import {
  DRAFT_BUDGET_BYTES,
  draftKey,
  emptyDraft,
  enterStage,
  loadExpeditionDraft,
  resetStage,
  runFiles,
  saveExpeditionDraft,
  serializeDraft,
  stageChanged,
  stageStatus,
  workspaceAt,
  type ExpeditionDraft,
} from "./expedition-drafts";

const land = getExpedition("expedition-land-office")!;
const [s1, s2, s3, s4] = land.stages.map((s) => s.id);

beforeEach(() => localStorage.clear());

describe("expedition drafts", () => {
  it("round-trips through storage and survives a reload", () => {
    const draft = { ...emptyDraft(land), files: { "app/main.py": "# mine" } };
    saveExpeditionDraft(land, draft);
    const { draft: loaded, updated } = loadExpeditionDraft(land);
    expect(updated).toBe(false);
    expect(loaded.files).toEqual({ "app/main.py": "# mine" });
    expect(loaded.version).toBe(land.fingerprint);
  });

  it("stores only edited, editable files", () => {
    const starter = land.stages[0].files.find((f) => f.path === "app/models.py")!.content;
    const draft = {
      ...emptyDraft(land),
      files: { "app/models.py": starter, "app/main.py": "# mine", "app/db.py": "# not mine", "app/evil.py": "x" },
    };
    expect(JSON.parse(serializeDraft(land, draft)).files).toEqual({ "app/main.py": "# mine" });
  });

  it("keeps the learner's code across a content update and says so", () => {
    localStorage.setItem(
      draftKey(land.id),
      JSON.stringify({ ...emptyDraft(land), version: "old", stageId: s3, passed: [s1], files: { "app/main.py": "# mine" } })
    );
    const { draft, updated } = loadExpeditionDraft(land);
    expect(updated).toBe(true);
    expect(draft.files).toEqual({ "app/main.py": "# mine" });
    expect(draft.stageId).toBe(s3);
    expect(draft.passed).toEqual([]);
  });

  it("starts fresh from corrupt or blocked storage", () => {
    localStorage.setItem(draftKey(land.id), "{not json");
    expect(loadExpeditionDraft(land).draft).toEqual(emptyDraft(land));
    localStorage.setItem(draftKey(land.id), JSON.stringify({ version: 3 }));
    expect(loadExpeditionDraft(land).draft).toEqual(emptyDraft(land));
  });

  it("carries code forward and adds each stage's files", () => {
    const draft = { ...emptyDraft(land), files: { "app/main.py": "# mine" } };
    const at1 = workspaceAt(land, draft, s1);
    const at4 = workspaceAt(land, draft, s4);
    expect(at1.map((f) => f.path)).toEqual(["app/__init__.py", "app/models.py", "app/main.py"]);
    expect(at4.find((f) => f.path === "app/main.py")!.content).toBe("# mine");
    expect(at4.find((f) => f.path === "app/faults.py")!.editable).toBe(false);
  });

  it("sends only editable files", () => {
    const files = runFiles(land, emptyDraft(land), s4);
    expect(Object.keys(files).sort()).toEqual(["app/main.py", "app/models.py", "app/recovery.py", "app/store.py"]);
  });

  it("resets a stage to how it was when first opened", () => {
    let draft: ExpeditionDraft = { ...emptyDraft(land), files: { "app/main.py": "# stage 1 work" } };
    draft = enterStage(land, draft, s2);
    expect(stageChanged(land, draft, s2)).toBe(false);
    draft = { ...draft, files: { ...draft.files, "app/main.py": "# broken in stage 2", "app/store.py": "# store" } };
    expect(stageChanged(land, draft, s2)).toBe(true);
    // Re-entering doesn't move the snapshot.
    draft = enterStage(land, enterStage(land, draft, s1), s2);
    const reset = resetStage(land, draft, s2);
    expect(reset.files).toEqual({ "app/main.py": "# stage 1 work" });
  });

  it("tracks stage status", () => {
    let draft = emptyDraft(land);
    expect(stageStatus(draft, s2)).toBe("not-started");
    draft = enterStage(land, draft, s2);
    expect(stageStatus(draft, s2)).toBe("in-progress");
    expect(stageStatus({ ...draft, passed: [s2] }, s2)).toBe("passed");
  });

  it("stays under the storage budget, dropping snapshots before files (ADR 0005 §10)", () => {
    // A full workspace: 200 KiB across the four editable files, in ~40-character lines.
    const line = "claims[plot] = Claim(prospector, plot)\n";
    const big = (tag: string) => `# ${tag}\n` + line.repeat(1_270);
    const paths = Object.keys(runFiles(land, emptyDraft(land), s4));
    let draft = emptyDraft(land);
    for (const stage of [s1, s2, s3, s4]) {
      draft = { ...enterStage(land, draft, stage), files: Object.fromEntries(paths.map((p) => [p, big(`${stage} ${p}`)])) };
    }
    const text = serializeDraft(land, draft);
    expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(DRAFT_BUDGET_BYTES);
    expect(JSON.parse(text).files).toEqual(draft.files);

    // A realistic draft keeps every snapshot.
    let small = emptyDraft(land);
    for (const stage of [s1, s2, s3, s4]) {
      small = { ...enterStage(land, small, stage), files: Object.fromEntries(paths.map((p) => [p, big(stage).slice(0, 3_000)])) };
    }
    const kept = serializeDraft(land, small);
    expect(Object.keys(JSON.parse(kept).stageStarts)).toHaveLength(4);
    expect(new TextEncoder().encode(kept).length).toBeLessThan(DRAFT_BUDGET_BYTES);
  });
});
