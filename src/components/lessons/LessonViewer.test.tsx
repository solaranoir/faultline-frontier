
import { render as rtlRender, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { LessonViewer } from "./LessonViewer";
import { circuitBreakerLesson } from "../../content/lessons/circuit-breaker";
import { getLearningModule } from "../../content/registry";
import { buildLessonActivities } from "./lesson-activities";

function render(ui: ReactElement) {
  return rtlRender(ui, { wrapper: MemoryRouter });
}

describe("LessonViewer", () => {
  it("renders lesson title and summary", () => {
    render(<LessonViewer lesson={circuitBreakerLesson} />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Circuit Breaker Recovery",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText("Learn how services recover safely.")
    ).toBeInTheDocument();
  });

  it("renders all learning objectives", () => {
    render(<LessonViewer lesson={circuitBreakerLesson} />);

    for (const objective of circuitBreakerLesson.learningObjectives) {
      expect(screen.getByText(objective)).toBeInTheDocument();
    }
  });

  it("renders Python code as text", () => {
    const { container } = render(
      <LessonViewer lesson={circuitBreakerLesson} />
    );

    const code = container.querySelector("pre code");

    expect(code).not.toBeNull();
    expect(code).toHaveTextContent("breaker.is_open");
  });

  it("shows each activity near the top and as a card at the end", () => {
    const module = getLearningModule("circuit-breaker-recovery")!;
    const activities = buildLessonActivities(module, {
      simulationComplete: true,
      quizPassed: false,
      challengePassed: false,
    });
    render(<LessonViewer lesson={module.lesson} activities={activities} />);

    const strip = screen.getByRole("navigation", { name: "Lesson activities" });
    const stripLinks = within(strip).getAllByRole("link");
    expect(stripLinks.map((link) => link.getAttribute("href"))).toEqual([
      "/lessons/circuit-breaker-recovery/simulation",
      "/lessons/circuit-breaker-recovery/quiz",
      "/lessons/circuit-breaker-recovery/challenge",
    ]);
    expect(stripLinks[0]).toHaveTextContent("(done)");

    for (const activity of activities) {
      expect(
        screen.getByRole("heading", { level: 3, name: activity.title })
      ).toBeInTheDocument();
    }
    expect(
      screen.getByRole("link", {
        name: `Revisit The Failure Range: ${module.simulation!.title}`,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: `Start The Proving Grounds: ${module.challenge!.title}`,
      })
    ).toBeInTheDocument();
  });

  it("hides activities when none are configured", () => {
    render(<LessonViewer lesson={circuitBreakerLesson} />);

    expect(
      screen.queryByRole("heading", {
        name: "Continue your expedition",
      })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: "Lesson activities" })
    ).not.toBeInTheDocument();
  });
});

