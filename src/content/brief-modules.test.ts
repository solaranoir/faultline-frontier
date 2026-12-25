import { describe, expect, it } from "vitest";
import { getLearningModule } from "./registry";
import { LessonSchema, QuizSchema, SimulationSchema } from "../schemas";

/** Daily Engineering Brief modules: one per edition, plus dailies that got their own module. */
const briefModules = [
  { source: "Edition 2", slug: "deadlines-and-concurrency", steps: 5, questions: 6 }, // Last Dispatch since issue 325
  { source: "Edition 3", slug: "backpressure-and-failures", steps: 5, questions: 6 }, // Signal Processing Pipeline since issue 322
  { source: "Edition 4", slug: "service-boundaries", steps: 6, questions: 6 }, // Observation Correction Service since issue 338
  { source: "Edition 5", slug: "outbox-and-replay-safety", steps: 5, questions: 6 }, // radio observation relay since issue 329
  { source: "Edition 6", slug: "sagas-and-clock-skew", steps: 5, questions: 6 }, // order saga lab since issue 337
  { source: "Edition 8", slug: "replication-and-quorums", steps: 5, questions: 6 },
  { source: "Edition 9", slug: "data-distribution-and-repair", steps: 5, questions: 6 },
  { source: "Edition 10", slug: "testing-assumptions", steps: 5, questions: 5 }, // token-bucket lab since issue 343
  { source: "Edition 11", slug: "poison-messages-and-shedding", steps: 5, questions: 7 },
  { source: "Edition 12", slug: "retries-and-shutdown", steps: 5, questions: 7 },
  { source: "Edition 13", slug: "tail-latency-and-isolation", steps: 5, questions: 7 },
  { source: "Edition 14", slug: "controlling-downstream-work", steps: 5, questions: 7 },
  { source: "Edition 15", slug: "recovery-stampede", steps: 5, questions: 7 },
  { source: "Edition 16", slug: "last-item", steps: 5, questions: 7 },
  { source: "Edition 18", slug: "expiring-claim", steps: 5, questions: 7 },
  { source: "Edition 19", slug: "what-happened-vs-known", steps: 5, questions: 6 },
  { source: "Edition 20", slug: "vanishing-checkpoint", steps: 5, questions: 7 },
  { source: "Edition 21", slug: "cache-creek", steps: 5, questions: 7 },
  { source: "Edition 22", slug: "overloaded-outpost", steps: 5, questions: 7 },
  { source: "Edition 24", slug: "noisy-neighbor", steps: 5, questions: 6 },
  { source: "Edition 25", slug: "adaptive-limits", steps: 5, questions: 6 },
  { source: "Nov 13 daily", slug: "phantom-commit", steps: 5, questions: 5 },
  { source: "Nov 15 daily", slug: "out-of-order", steps: 5, questions: 6 },
  { source: "Nov 19 daily", slug: "snapshot-smuggler", steps: 5, questions: 6 },
  { source: "Nov 20 daily", slug: "green-dashboard", steps: 5, questions: 7 },
  { source: "Nov 21 daily", slug: "two-version-frontier", steps: 5, questions: 6 },
];

describe.each(briefModules)("$source module ($slug)", ({ slug, steps, questions }) => {
  const module = getLearningModule(slug);

  it("registers a published lesson with simulation and quiz", () => {
    expect(module).toBeDefined();
    expect(LessonSchema.parse(module!.lesson).published).toBe(true);
    expect(SimulationSchema.parse(module!.simulation).steps).toHaveLength(steps);
    expect(QuizSchema.parse(module!.quiz).questions).toHaveLength(questions);
    expect(module!.lesson.simulationId).toBe(module!.simulation!.id);
    expect(module!.lesson.quizId).toBe(module!.quiz!.id);
  });

  it("includes the lab, interview question, and engineering principle", () => {
    const text = module!.lesson.content
      .map((block) => ("content" in block ? block.content : block.code))
      .join("\n");
    // Since issue 325, Edition 2's module is itself the lab (Last Dispatch).
    if (slug !== "deadlines-and-concurrency") expect(text).toMatch(/\d+-MINUTE LAB/);
    expect(text).toMatch(/INTERVIEW:/);
    expect(text).toMatch(/PRINCIPLE:/);
  });
});
