import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { LearningRoutes } from "../components/learning/LearningRoutes";
import { ProgressProvider } from "./ProgressProvider";
import { ThemeProvider } from "../theme/ThemeProvider";
import { loadProgress } from "./progress-storage";
import { getLearningModule, learningPath } from "../content/registry";

const slug = "circuit-breaker-recovery";
const lessonPath = `/lessons/${slug}`;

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

describe("learner progress integration", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("shows an empty Mission Manifest on a fresh lesson", () => {
    renderAt(lessonPath);

    const log = screen.getByRole("region", {
      name: "Lesson progress",
    });

    expect(within(log).getByRole("heading", { name: "Mission Manifest" })).toBeInTheDocument();

    expect(within(log).getByText("0%")).toBeInTheDocument();
    expect(
      within(log).getByText(/Best quiz score:\s*Not attempted/)
    ).toBeInTheDocument();
    expect(
      within(log).getByText(/Best challenge score:\s*Not attempted/)
    ).toBeInTheDocument();
    expect(within(log).getByRole("link", { name: "The Proving Grounds challenge passed" })).toBeInTheDocument();
  });

  it("marks the lesson complete from the lesson page", async () => {
    const user = userEvent.setup();
    renderAt(lessonPath);

    await user.click(
      screen.getByRole("button", { name: "Mark lesson complete" })
    );

    expect(
      screen.getByRole("button", { name: "Lesson completed" })
    ).toBeDisabled();
    expect(loadProgress().lessons[slug].lessonCompletedAt).toBeDefined();
  });

  it("records simulation completion after the final step", async () => {
    const user = userEvent.setup();
    const steps = getLearningModule(slug)!.simulation!.steps.length;
    renderAt(`${lessonPath}/simulation`);

    const next = screen.getByRole("button", { name: "Next" });

    for (let i = 0; i < steps - 1; i++) {
      await user.click(next);
    }
    expect(loadProgress().lessons[slug]).toBeUndefined();

    await user.click(next);
    expect(
      loadProgress().lessons[slug].simulationCompletedAt
    ).toBeDefined();
  });

  it("records a quiz attempt on submit", async () => {
    const user = userEvent.setup();
    const quiz = getLearningModule(slug)!.quiz!;
    renderAt(`${lessonPath}/quiz`);

    // Answer every question with the first available choice.
    for (const question of quiz.questions) {
      if (question.type === "true-false") {
        await user.click(
          screen.getAllByRole("radio", { name: "True" })[0]
        );
      } else {
        const firstOption = question.options[0].text;
        const input =
          question.type === "multiple-choice"
            ? screen.getByRole("checkbox", { name: firstOption })
            : screen.getByRole("radio", { name: firstOption });
        await user.click(input);
      }
    }

    await user.click(
      screen.getByRole("button", { name: "Submit answers" })
    );

    const attempts = loadProgress().lessons[slug].quizAttempts;
    expect(attempts).toHaveLength(1);
    expect(attempts[0].score).toBeGreaterThanOrEqual(0);
    expect(attempts[0].score).toBeLessThanOrEqual(100);
  });
});

describe("catalog progress", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("reflects completed milestones on the catalog", async () => {
    const user = userEvent.setup();
    renderAt(lessonPath);

    await user.click(
      screen.getByRole("button", { name: "Mark lesson complete" })
    );
    await user.click(within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole("link", { name: "Trail" }));

    expect(
      screen.getByRole("progressbar", {
        name: "Circuit Breaker Recovery completion",
      })
    ).toHaveAttribute("value", "1");
    expect(screen.getByText(`0 of ${learningPath.length} lessons fully cleared`)).toBeInTheDocument();
  });
});
