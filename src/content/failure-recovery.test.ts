import { describe, expect, it } from "vitest";
import { getLearningModule } from "./registry";
import { LessonSchema, QuizSchema, SimulationSchema } from "../schemas";

describe("October 16 failure recovery module", () => {
  const module = getLearningModule("distributed-systems-failure-recovery-01");
  it("registers a published, valid lesson", () => {
    expect(module).toBeDefined();
    expect(LessonSchema.parse(module!.lesson).published).toBe(true);
  });
  it("links valid simulation and quiz", () => {
    expect(SimulationSchema.parse(module!.simulation).steps).toHaveLength(4);
    expect(QuizSchema.parse(module!.quiz).questions).toHaveLength(6);
    expect(module!.lesson.simulationId).toBe(module!.simulation!.id);
    expect(module!.lesson.quizId).toBe(module!.quiz!.id);
  });
});

describe("Stale Marshal module", () => {
  const module = getLearningModule("stale-marshal");
  it("registers lesson, simulation, and quiz with matching ids", () => {
    expect(module).toBeDefined();
    expect(module!.lesson.simulationId).toBe(module!.simulation!.id);
    expect(module!.lesson.quizId).toBe(module!.quiz!.id);
  });
});
