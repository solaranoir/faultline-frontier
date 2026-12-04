import { describe, expect, it } from "vitest";
import { getLearningModule } from "./registry";
import { LessonSchema, QuizSchema, SimulationSchema } from "../schemas";

/** Daily Engineering Brief modules: one per edition. */
const briefModules = [
  { edition: 2, slug: "deadlines-and-concurrency", steps: 5, questions: 7 },
  { edition: 3, slug: "backpressure-and-failures", steps: 5, questions: 7 },
  { edition: 4, slug: "service-boundaries", steps: 4, questions: 7 },
  { edition: 5, slug: "outbox-and-replay-safety", steps: 5, questions: 7 },
  { edition: 6, slug: "sagas-and-clock-skew", steps: 5, questions: 7 },
  { edition: 8, slug: "replication-and-quorums", steps: 5, questions: 7 },
  { edition: 9, slug: "data-distribution-and-repair", steps: 5, questions: 7 },
  { edition: 10, slug: "testing-assumptions", steps: 5, questions: 7 },
  { edition: 11, slug: "poison-messages-and-shedding", steps: 5, questions: 7 },
  { edition: 12, slug: "retries-and-shutdown", steps: 5, questions: 7 },
  { edition: 13, slug: "tail-latency-and-isolation", steps: 5, questions: 7 },
  { edition: 14, slug: "controlling-downstream-work", steps: 5, questions: 7 },
  { edition: 15, slug: "recovery-stampede", steps: 5, questions: 7 },
  { edition: 16, slug: "last-item", steps: 5, questions: 7 },
  { edition: 18, slug: "expiring-claim", steps: 5, questions: 7 },
  { edition: 19, slug: "what-happened-vs-known", steps: 5, questions: 6 },
  { edition: 20, slug: "vanishing-checkpoint", steps: 5, questions: 7 },
  { edition: 21, slug: "cache-creek", steps: 5, questions: 7 },
  { edition: 22, slug: "overloaded-outpost", steps: 5, questions: 7 },
  { edition: 24, slug: "noisy-neighbor", steps: 5, questions: 6 },
  { edition: 25, slug: "adaptive-limits", steps: 5, questions: 6 },
];

describe.each(briefModules)("Edition $edition module ($slug)", ({ slug, steps, questions }) => {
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
    expect(text).toMatch(/\d+-MINUTE LAB/);
    expect(text).toMatch(/INTERVIEW:/);
    expect(text).toMatch(/PRINCIPLE:/);
  });
});
