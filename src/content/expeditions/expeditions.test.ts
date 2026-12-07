import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { buildExpedition, ExpeditionManifestSchema, filesThrough, HINTS_PER_STAGE, MAX_EDITABLE_FILES, MAX_FILE_BYTES } from "../../schemas/expedition";
import { learningPath } from "../registry";
import { expeditionLinks } from "./catalog";
import { expeditionTests } from "./concepts";
import manifests from "./generated/expeditions.json";
import { expeditions, getExpedition } from "./index";
import { landOfficeContent } from "./land-office";

const slugs = new Set(learningPath.map((m) => m.lesson.slug));
const manifest = () => structuredClone((manifests as Record<string, unknown>)["expedition-land-office"]) as {
  stages: { id: string; files: { path: string; editable: boolean; content: string }[]; tests: { testId: string; visibility: string }[] }[];
  fingerprint: string;
};
const content = () => structuredClone(landOfficeContent);

describe("Frontier Expeditions", () => {
  // Vitest runs from the repository root.
  it("the browser's manifest is the runner's, byte for byte", () => {
    const runner = readFileSync("services/runner/contract/expeditions.json", "utf-8");
    const web = readFileSync("src/content/expeditions/generated/expeditions.json", "utf-8");
    expect(web).toBe(runner);
  });

  it("every expedition's content matches its manifest, stage for stage and test for test", () => {
    expect(expeditions.map((e) => e.id)).toEqual(["expedition-land-office"]);
    const land = getExpedition("expedition-land-office")!;
    expect(land.stages.map((s) => s.id)).toEqual(["stage-1-office", "stage-2-ledger", "stage-3-rush", "stage-4-fire"]);
    for (const stage of land.stages) {
      expect(stage.hints).toHaveLength(HINTS_PER_STAGE);
      for (const test of stage.tests) expect(test.name && test.visibility && test.concepts.length).toBeTruthy();
    }
    expect(land.image).toBe("project");
    expect(land.version).toBe(1);
  });

  it("the workspace carries files forward, as the runner does", () => {
    const land = getExpedition("expedition-land-office")!;
    expect(filesThrough(land, "stage-1-office").filter((f) => f.editable).map((f) => f.path)).toEqual(["app/models.py", "app/main.py"]);
    expect(filesThrough(land, "stage-4-fire").filter((f) => f.editable).map((f) => f.path).sort()).toEqual([
      "app/main.py",
      "app/models.py",
      "app/recovery.py",
      "app/store.py",
    ]);
    expect(() => filesThrough(land, "stage-9")).toThrow("unknown stage");
  });

  describe("refuses a mismatch with the runner", () => {
    it("a test the runner doesn't have", () => {
      const c = content();
      c.stages[0].tests.extra_test = { name: "Extra", description: "x", concepts: ["C-PF-01"] };
      expect(() => buildExpedition(manifest(), c, slugs)).toThrow(/stage-1-office: tests differ/);
    });
    it("a missing or reordered stage", () => {
      const c = content();
      c.stages.reverse();
      expect(() => buildExpedition(manifest(), c, slugs)).toThrow(/stages differ/);
      const d = content();
      d.stages.pop();
      expect(() => buildExpedition(manifest(), d, slugs)).toThrow(/stages differ/);
    });
    it("an unknown recommended lesson", () => {
      const c = content();
      c.recommendedLessons.push("no-such-lesson");
      expect(() => buildExpedition(manifest(), c, slugs)).toThrow(/unknown lesson no-such-lesson/);
    });
    it("content that breaks its own rules", () => {
      const c = content();
      c.stages[0].hints.pop();
      expect(() => buildExpedition(manifest(), c, slugs)).toThrow();
      const d = content();
      d.stages[0].tests.office_files_a_claim.concepts = ["idempotency"];
      expect(() => buildExpedition(manifest(), d, slugs)).toThrow();
    });
  });

  describe("refuses an invalid manifest", () => {
    const refused = (change: (m: ReturnType<typeof manifest>) => void) => {
      const m = manifest();
      change(m);
      return !ExpeditionManifestSchema.safeParse(m).success;
    };
    it.each(["../etc/passwd.py", "/app/x.py", "app//x.py", "app/./x.py", "App/X.py", "app/x.sh", "app\\x.py"])("unsafe path %s", (path) => {
      expect(refused((m) => m.stages[0].files.push({ path, editable: true, content: "" }))).toBe(true);
    });
    it("duplicate files, stages and tests", () => {
      expect(refused((m) => m.stages[1].files.push({ ...m.stages[0].files[0] }))).toBe(true);
      expect(refused((m) => (m.stages[1].id = m.stages[0].id))).toBe(true);
      expect(refused((m) => m.stages[1].tests.push({ ...m.stages[0].tests[0] }))).toBe(true);
    });
    it("a stage without a public test, or without tests", () => {
      expect(refused((m) => (m.stages[0].tests = m.stages[0].tests.map((t) => ({ ...t, visibility: "hidden" }))))).toBe(true);
      expect(refused((m) => (m.stages[0].tests = []))).toBe(true);
    });
    it("files over the caps", () => {
      expect(refused((m) => m.stages[0].files.push({ path: "app/big.py", editable: true, content: "x".repeat(MAX_FILE_BYTES + 1) }))).toBe(true);
      expect(
        refused((m) => {
          for (let i = 0; i <= MAX_EDITABLE_FILES; i++) m.stages[0].files.push({ path: `app/m${i}.py`, editable: true, content: "" });
        })
      ).toBe(true);
      expect(
        refused((m) => {
          for (let i = 0; i < 4; i++) m.stages[0].files.push({ path: `app/b${i}.py`, editable: false, content: "x".repeat(60_000) });
        })
      ).toBe(true);
    });
    it("a missing or malformed fingerprint, or unknown fields", () => {
      expect(refused((m) => (m.fingerprint = "abc"))).toBe(true);
      expect(refused((m) => Object.assign(m, { testCode: "def test_x(): pass" }))).toBe(true);
    });
  });
});

describe("the Marshal's Log's summary of expedition tests", () => {
  it("names every test of every expedition, with its stage and visibility from the runner", () => {
    for (const expedition of expeditions) {
      const link = expeditionLinks.find((l) => l.id === expedition.id)!;
      const summary = expeditionTests[link.slug];
      const fromRunner = expedition.stages.flatMap((stage) =>
        stage.tests.map((t) => [t.testId, { stageId: stage.id, hidden: t.visibility === "hidden", name: t.name, concepts: t.concepts }] as const)
      );
      expect(Object.keys(summary).sort()).toEqual(fromRunner.map(([id]) => id).sort());
      for (const [testId, expected] of fromRunner) expect(summary[testId], testId).toEqual(expected);
    }
  });
});
