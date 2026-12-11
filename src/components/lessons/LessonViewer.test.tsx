
import { render as rtlRender, screen } from "@testing-library/react";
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
  it("renders the summary; the title belongs to the mission header", () => {
    render(<LessonViewer lesson={circuitBreakerLesson} />);

    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Circuit Breaker Recovery" })).toBeInTheDocument();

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
    const first = circuitBreakerLesson.content.find((block) => block.type === "code");

    expect(code).not.toBeNull();
    expect(first?.type).toBe("code");
    expect(code!.textContent).toBe(first?.type === "code" ? first.code : undefined);
  });

  it("shows each activity as a card at the end", () => {
    const module = getLearningModule("circuit-breaker-recovery")!;
    const activities = buildLessonActivities(module, {
      simulationComplete: true,
      quizPassed: false,
      challengePassed: false,
    });
    render(<LessonViewer lesson={module.lesson} activities={activities} />);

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

  it("puts section anchors on the blocks they name", () => {
    const { container } = render(
      <LessonViewer
        lesson={circuitBreakerLesson}
        presentation={{
          sections: [{ id: "the-recovery", title: "Recovery", blockIndex: 1, blockStart: "zzz-not-an-opener" }],
          diagramsAfter: new Map(),
          comparisons: new Map(),
          annotations: new Map(),
          definitions: new Map(),
        }}
      />
    );
    const anchor = container.querySelector("#the-recovery")!;
    expect(anchor).toHaveAttribute("tabindex", "-1");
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

