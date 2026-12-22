import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { clearModuleBodies, primeModuleBodies } from "../../content/bodies";
import * as lessonManual from "../lessons/lesson-manual";
import { primeLessonManual } from "../lessons/use-lesson-manual";
import { getLearningModule, learningPath } from "../../content/registry";
import { ProgressProvider } from "../../progress/ProgressProvider";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { LearningRoutes } from "./LearningRoutes";

function renderAt(path: string) {
  return render(
    <ThemeProvider>
      <ProgressProvider>
        <MemoryRouter initialEntries={[path]}>
          <LearningRoutes />
        </MemoryRouter>
      </ProgressProvider>
    </ThemeProvider>
  );
}

/**
 * Issue 405: a lesson page renders its mission header and tabs from the
 * catalog at once, and its activity once the module's content (and, for the
 * Field Manual, the manual's code) has loaded. The test setup preloads both;
 * these tests start with neither.
 */
describe("lesson content on demand", () => {
  beforeEach(() => {
    clearModuleBodies();
    primeLessonManual(undefined);
  });
  afterAll(() => {
    primeModuleBodies(learningPath);
    primeLessonManual(lessonManual);
  });

  const module = getLearningModule("duplicate-writes")!;

  it("shows the Field Manual after the header, once the lesson has loaded", async () => {
    renderAt("/lessons/duplicate-writes");
    expect(screen.getByRole("heading", { level: 1, name: module.lesson.title })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Loading the mission…");
    expect(await screen.findByRole("article", { name: module.lesson.title })).toBeInTheDocument();
  });

  it.each([
    ["simulation", "The Failure Range"],
    ["quiz", "Knowledge Check"],
    ["challenge", "The Proving Grounds"],
  ])("loads the %s page's activity on demand", async (activity, tab) => {
    renderAt(`/lessons/duplicate-writes/${activity}`);
    expect(screen.getByText(module.lesson.title, { selector: "h1, h2, p" })).toBeInTheDocument();
    expect(screen.getAllByText(tab).length).toBeGreaterThan(0);
    expect(screen.getByText("Loading the mission…")).toBeInTheDocument();
    await screen.findByRole("heading", {
      name:
        activity === "simulation"
          ? module.simulation!.title
          : activity === "quiz"
            ? module.quiz!.title
            : module.challenge!.title,
    });
    expect(screen.queryByText("Loading the mission…")).not.toBeInTheDocument();
  });
});
