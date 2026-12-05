import { z } from "zod";

export const REFERENCE_SECTIONS = [
  { id: "concurrency", title: "Concurrency & Async" },
  { id: "resilience", title: "Resilience" },
  { id: "messaging", title: "Messaging" },
  { id: "databases", title: "Databases" },
  { id: "architecture", title: "Distributed Architecture" },
  { id: "python", title: "Python Language" },
  { id: "testing", title: "Testing" },
  { id: "observability", title: "Performance & Observability" },
] as const;

export type ReferenceSectionId = (typeof REFERENCE_SECTIONS)[number]["id"];

const sectionIds = REFERENCE_SECTIONS.map((s) => s.id) as [
  ReferenceSectionId,
  ...ReferenceSectionId[],
];

export const ReferenceEntrySchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  section: z.enum(sectionIds),
  title: z.string().min(1),
  summary: z.string().min(1),
  language: z.enum(["python", "sql"]),
  code: z.string().min(1),
  testingTip: z.string().min(1),
  /** Lesson slugs that teach this entry; the first is the main one. */
  lessons: z.array(z.string().min(1)).min(1),
});

export type ReferenceEntry = z.infer<typeof ReferenceEntrySchema>;
