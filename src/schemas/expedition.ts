import { z } from "zod";

/**
 * Frontier Expeditions (ADR 0005, #175). Two halves, checked against each other:
 *
 * - the **manifest**, generated from the runner's authoritative definition
 *   (`src/content/expeditions/generated/expeditions.json`): stages, files, test
 *   IDs, limits, version and fingerprint. Never test code.
 * - the **content**, written here: briefing, stage instructions, layered hints,
 *   walkthroughs, and each test's name, description and concepts.
 */

// ADR 0005 §7. Keep in sync with services/runner/src/faultline_runner/expeditions/__init__.py.
export const MAX_EDITABLE_FILES = 12;
export const MAX_FILE_BYTES = 64 * 1024;
export const MAX_WORKSPACE_BYTES = 200 * 1024;
export const HINTS_PER_STAGE = 3;

export const SAFE_PATH = /^[a-z_][a-z0-9_]*(\/[a-z_][a-z0-9_]*)*\.(py|sql|md)$/;
const SafeId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
const TestId = z.string().regex(/^[a-z][a-z0-9_]{0,99}$/);
/** The concept IDs of ADR 0004 §5; the set itself arrives with Phase 5 (#166). */
const ConceptId = z.string().regex(/^C-[A-Z]{2}-\d{2}$/);
const bytes = (text: string) => new TextEncoder().encode(text).length;

export const ExpeditionFileSchema = z
  .object({ path: z.string().regex(SAFE_PATH), editable: z.boolean(), content: z.string().refine((c) => bytes(c) <= MAX_FILE_BYTES) })
  .strict();

const ManifestStageSchema = z
  .object({
    id: SafeId,
    files: z.array(ExpeditionFileSchema),
    tests: z.array(z.object({ testId: TestId, visibility: z.enum(["public", "hidden"]) }).strict()).min(1),
  })
  .strict()
  .refine((stage) => stage.tests.some((t) => t.visibility === "public"), "every stage needs a public test");

export const ExpeditionManifestSchema = z
  .object({
    version: z.number().int().positive(),
    fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
    image: z.enum(["python", "project"]),
    timeLimitSeconds: z.number().int().positive(),
    memoryLimitMb: z.number().int().positive(),
    stages: z.array(ManifestStageSchema).min(1),
  })
  .strict()
  .superRefine((manifest, ctx) => {
    const unique = (values: string[], what: string) => {
      const seen = new Set<string>();
      for (const value of values) {
        if (seen.has(value)) ctx.addIssue({ code: "custom", message: `${what} ${value} appears twice` });
        seen.add(value);
      }
    };
    const files = manifest.stages.flatMap((s) => s.files);
    unique(manifest.stages.map((s) => s.id), "stage");
    unique(manifest.stages.flatMap((s) => s.tests.map((t) => t.testId)), "test");
    unique(files.map((f) => f.path), "file");
    if (files.filter((f) => f.editable).length > MAX_EDITABLE_FILES)
      ctx.addIssue({ code: "custom", message: `more than ${MAX_EDITABLE_FILES} editable files` });
    if (files.reduce((sum, f) => sum + bytes(f.content), 0) > MAX_WORKSPACE_BYTES)
      ctx.addIssue({ code: "custom", message: `the workspace starts over ${MAX_WORKSPACE_BYTES} bytes` });
  });
export type ExpeditionManifest = z.infer<typeof ExpeditionManifestSchema>;

const Paragraphs = z.array(z.string().min(1)).min(1);

const StageContentSchema = z
  .object({
    id: SafeId,
    title: z.string().min(1),
    goal: z.string().min(1),
    instructions: Paragraphs,
    /** From a nudge to nearly the answer, revealed one at a time (ADR 0005 decision 7). */
    hints: z.array(z.string().min(1)).length(HINTS_PER_STAGE),
    /** Shown once the stage has passed. */
    walkthrough: Paragraphs,
    tests: z.record(TestId, z.object({ name: z.string().min(1), description: z.string().min(1), concepts: z.array(ConceptId).min(1) }).strict()),
  })
  .strict();

export const ExpeditionContentSchema = z
  .object({
    id: SafeId,
    title: z.string().min(1),
    summary: z.string().min(1),
    briefing: Paragraphs,
    /** Advisory only: nothing is ever locked (ADR 0004, 7.6). */
    recommendedLessons: z.array(z.string().min(1)),
    stages: z.array(StageContentSchema).min(1),
  })
  .strict();
export type ExpeditionContent = z.infer<typeof ExpeditionContentSchema>;

type StageContent = z.infer<typeof StageContentSchema>;
type ManifestStage = z.infer<typeof ManifestStageSchema>;
export type ExpeditionTest = ManifestStage["tests"][number] & StageContent["tests"][string];
export type ExpeditionStage = Omit<StageContent, "tests"> & Omit<ManifestStage, "tests"> & { tests: ExpeditionTest[] };
export type Expedition = Omit<ExpeditionContent, "stages"> & Omit<ExpeditionManifest, "stages"> & { stages: ExpeditionStage[] };

/**
 * Joins content to its manifest. Every stage and test must match one for one,
 * in order, so the browser and the runner never disagree.
 */
export function buildExpedition(manifest: unknown, content: unknown, lessonSlugs: ReadonlySet<string>): Expedition {
  const m = ExpeditionManifestSchema.parse(manifest);
  const c = ExpeditionContentSchema.parse(content);
  const problems: string[] = [];
  const manifestStages = m.stages.map((s) => s.id).join(", ");
  const contentStages = c.stages.map((s) => s.id).join(", ");
  if (manifestStages !== contentStages) problems.push(`stages differ: runner has ${manifestStages}; content has ${contentStages}`);
  m.stages.forEach((stage, index) => {
    const written = c.stages[index];
    if (!written) return;
    const runner = stage.tests.map((t) => t.testId).sort().join(", ");
    const described = Object.keys(written.tests).sort().join(", ");
    if (runner !== described) problems.push(`${stage.id}: tests differ: runner has ${runner}; content has ${described}`);
  });
  for (const slug of c.recommendedLessons) if (!lessonSlugs.has(slug)) problems.push(`unknown lesson ${slug}`);
  if (problems.length) throw new Error(`expedition ${c.id}: ${problems.join("; ")}`);
  const { stages: _unused, ...rest } = m;
  void _unused;
  return {
    ...c,
    ...rest,
    stages: m.stages.map((stage, index) => {
      const written = c.stages[index];
      return { ...written, ...stage, tests: stage.tests.map((t) => ({ ...t, ...written.tests[t.testId] })) };
    }),
  };
}

/** Every file in the workspace at a stage, earlier stages' first (mirrors the runner's files_through). */
export function filesThrough(expedition: Expedition, stageId: string) {
  const index = expedition.stages.findIndex((s) => s.id === stageId);
  if (index < 0) throw new Error(`unknown stage ${stageId}`);
  return expedition.stages.slice(0, index + 1).flatMap((s) => s.files);
}
